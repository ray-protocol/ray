use ray_router::{
    CCTP_FORWARDER, Error, Leg, LegSent, MESSAGE_TRANSMITTER, MessageTransmitter, RAY_FACTORY,
    RayRouter, RayRouterClient, USDC,
};
use soroban_sdk::{
    Address, Bytes, BytesN, Env, Event, IntoVal, String, Symbol, Vec, contract, contractimpl,
    contracttype, symbol_short,
    testutils::{Address as _, AuthorizedFunction, AuthorizedInvocation, Events as _},
    vec,
};

const SPIKE_OWNER: &str = "GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP";
const ONE_USDC: i128 = 1_000_000;
const BASE_SEPOLIA: u32 = 6;
const ARBITRUM_SEPOLIA: u32 = 3;
const ARC_TESTNET: u32 = 26;

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct SentMessage {
    pub caller: Address,
    pub destination_domain: u32,
    pub recipient: BytesN<32>,
    pub destination_caller: BytesN<32>,
    pub min_finality_threshold: u32,
    pub message_body: Bytes,
}

#[contract]
pub struct FakeMessageTransmitter;

#[contractimpl]
impl MessageTransmitter for FakeMessageTransmitter {
    fn send_message(
        env: Env,
        caller: Address,
        destination_domain: u32,
        recipient: BytesN<32>,
        destination_caller: BytesN<32>,
        min_finality_threshold: u32,
        message_body: Bytes,
    ) {
        caller.require_auth();
        let mut sent = FakeMessageTransmitter::sent(env.clone());
        sent.push_back(SentMessage {
            caller,
            destination_domain,
            recipient,
            destination_caller,
            min_finality_threshold,
            message_body,
        });
        env.storage().instance().set(&symbol_short!("sent"), &sent);
    }
}

#[contractimpl]
impl FakeMessageTransmitter {
    pub fn sent(env: Env) -> Vec<SentMessage> {
        env.storage()
            .instance()
            .get(&symbol_short!("sent"))
            .unwrap_or(Vec::new(&env))
    }
}

struct Setup<'a> {
    env: Env,
    router: RayRouterClient<'a>,
    transmitter: FakeMessageTransmitterClient<'a>,
}

fn setup() -> Setup<'static> {
    let env = Env::default();
    let transmitter_id = Address::from_str(&env, MESSAGE_TRANSMITTER);
    env.register_at(&transmitter_id, FakeMessageTransmitter, ());
    let router_id = env.register(RayRouter, ());
    Setup {
        router: RayRouterClient::new(&env, &router_id),
        transmitter: FakeMessageTransmitterClient::new(&env, &transmitter_id),
        env,
    }
}

fn leg(domain: u32, amount: i128, max_fee: i128) -> Leg {
    Leg {
        domain,
        amount,
        max_fee,
    }
}

fn address(env: &Env, strkey: &str) -> Address {
    Address::from_str(env, strkey)
}

fn string(env: &Env, s: &str) -> String {
    String::from_str(env, s)
}

#[test]
fn withdraw_needs_the_owners_authorization() {
    let s = setup();
    let owner = address(&s.env, SPIKE_OWNER);

    let result = s.router.try_withdraw(
        &owner,
        &0,
        &string(&s.env, SPIKE_OWNER),
        &vec![&s.env, leg(BASE_SEPOLIA, ONE_USDC, 156)],
    );

    assert!(matches!(result, Err(Err(_))), "{result:?}");
    assert_eq!(s.transmitter.sent().len(), 0);
}

#[test]
fn the_owner_authorizes_every_argument_of_the_withdrawal() {
    let s = setup();
    s.env.mock_all_auths();
    let owner = address(&s.env, SPIKE_OWNER);
    let recipient = string(&s.env, SPIKE_OWNER);
    let legs = vec![&s.env, leg(BASE_SEPOLIA, ONE_USDC, 156)];

    s.router.withdraw(&owner, &7, &recipient, &legs);

    assert_eq!(
        s.env.auths(),
        std::vec![(
            owner.clone(),
            AuthorizedInvocation {
                function: AuthorizedFunction::Contract((
                    s.router.address.clone(),
                    Symbol::new(&s.env, "withdraw"),
                    (owner, 7u32, recipient, legs).into_val(&s.env),
                )),
                sub_invocations: std::vec![],
            }
        )]
    );
}

#[test]
fn a_contract_cannot_be_the_owner() {
    let s = setup();
    s.env.mock_all_auths();
    let owner = Address::generate(&s.env);

    let result = s.router.try_withdraw(
        &owner,
        &0,
        &string(&s.env, SPIKE_OWNER),
        &vec![&s.env, leg(BASE_SEPOLIA, ONE_USDC, 156)],
    );

    assert_eq!(result, Err(Ok(Error::OwnerNotAnAccount)));
    assert_eq!(s.transmitter.sent().len(), 0);
}

#[test]
fn a_g_c_or_m_recipient_is_sent_as_it_was_signed() {
    for recipient in [
        SPIKE_OWNER,
        "CAAACAQDAQCQMBYIBEFAWDANBYHRAEISCMKBKFQXDAMRUGY4DUPB6N4O",
        "MAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4AAAAAAAAAAAAA7FUE",
    ] {
        let s = setup();
        s.env.mock_all_auths();

        s.router.withdraw(
            &address(&s.env, SPIKE_OWNER),
            &0,
            &string(&s.env, recipient),
            &vec![&s.env, leg(BASE_SEPOLIA, ONE_USDC, 156)],
        );

        let body = s.transmitter.sent().get_unchecked(0).message_body;
        assert_eq!(
            body.slice(101..),
            Bytes::from_slice(&s.env, recipient.as_bytes()),
            "{recipient}"
        );
    }
}

#[test]
fn a_recipient_that_is_not_a_g_c_or_m_strkey_is_refused() {
    for (recipient, error) in [
        ("", Error::RecipientNotAStellarAddress),
        (
            "SAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP",
            Error::RecipientNotAStellarAddress,
        ),
        (
            "0xe807138d58d3fdD0fF9Fab6bcf0751bB291878FB",
            Error::RecipientNotAStellarAddress,
        ),
        (
            "TAAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCENW",
            Error::RecipientNotAStellarAddress,
        ),
        (
            "LAAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCAIBAEAQCEQT",
            Error::RecipientNotAStellarAddress,
        ),
        (
            "gar6bu7etk6j4ufblf4j5mstw5rn7duyadykaepz3vamflwc4ei4a3pp",
            Error::RecipientNotAStellarAddress,
        ),
        (USDC, Error::RecipientIsUsdc),
        (CCTP_FORWARDER, Error::RecipientIsCctpForwarder),
    ] {
        let s = setup();
        s.env.mock_all_auths();

        let result = s.router.try_withdraw(
            &address(&s.env, SPIKE_OWNER),
            &0,
            &string(&s.env, recipient),
            &vec![&s.env, leg(BASE_SEPOLIA, ONE_USDC, 156)],
        );

        assert_eq!(result, Err(Ok(error)), "{recipient}");
        assert_eq!(s.transmitter.sent().len(), 0);
    }
}

#[test]
fn a_recipient_with_a_bad_checksum_is_refused_by_sorobans_parser() {
    for recipient in [
        "GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PQ",
        "CAAACAQDAQCQMBYIBEFAWDANBYHRAEISCMKBKFQXDAMRUGY4DUPB6N4P",
        "MAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4AAAAAAAAAAAAA7FUF",
        "GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3P",
    ] {
        let s = setup();
        s.env.mock_all_auths();

        let result = s.router.try_withdraw(
            &address(&s.env, SPIKE_OWNER),
            &0,
            &string(&s.env, recipient),
            &vec![&s.env, leg(BASE_SEPOLIA, ONE_USDC, 156)],
        );

        assert!(matches!(result, Err(Err(_))), "{recipient}: {result:?}");
        assert_eq!(s.transmitter.sent().len(), 0);
    }
}

#[test]
fn every_leg_rule_is_checked_before_any_message_is_sent() {
    let ok = leg(BASE_SEPOLIA, ONE_USDC, 156);
    for (legs, error) in [
        (std::vec![], Error::NoLegs),
        (
            std::vec![
                ok.clone(),
                leg(ARBITRUM_SEPOLIA, ONE_USDC, 0),
                leg(ARC_TESTNET, ONE_USDC, 0),
                leg(BASE_SEPOLIA, ONE_USDC, 0),
            ],
            Error::TooManyLegs,
        ),
        (
            std::vec![ok.clone(), leg(BASE_SEPOLIA, ONE_USDC, 0)],
            Error::DuplicateDomain,
        ),
        (std::vec![leg(0, ONE_USDC, 0)], Error::UnknownDomain),
        (std::vec![leg(27, ONE_USDC, 0)], Error::UnknownDomain),
        (
            std::vec![ok.clone(), leg(5, ONE_USDC, 0)],
            Error::UnknownDomain,
        ),
        (
            std::vec![leg(BASE_SEPOLIA, ONE_USDC - 1, 0)],
            Error::AmountBelowMinimum,
        ),
        (
            std::vec![ok.clone(), leg(ARC_TESTNET, -ONE_USDC, 0)],
            Error::AmountBelowMinimum,
        ),
        (
            std::vec![leg(BASE_SEPOLIA, ONE_USDC, ONE_USDC)],
            Error::MaxFeeOutOfRange,
        ),
        (
            std::vec![leg(BASE_SEPOLIA, ONE_USDC, ONE_USDC + 1)],
            Error::MaxFeeOutOfRange,
        ),
        (
            std::vec![ok.clone(), leg(ARC_TESTNET, ONE_USDC, -1)],
            Error::MaxFeeOutOfRange,
        ),
    ] {
        let s = setup();
        s.env.mock_all_auths();
        let legs = Vec::from_slice(&s.env, &legs);

        let result = s.router.try_withdraw(
            &address(&s.env, SPIKE_OWNER),
            &0,
            &string(&s.env, SPIKE_OWNER),
            &legs,
        );

        assert_eq!(result, Err(Ok(error)), "{legs:?}");
        assert_eq!(s.transmitter.sent().len(), 0);
    }
}

#[test]
fn each_leg_on_the_edge_of_the_rules_is_sent() {
    let s = setup();
    s.env.mock_all_auths();
    let legs = vec![
        &s.env,
        leg(ARC_TESTNET, ONE_USDC, ONE_USDC - 1),
        leg(BASE_SEPOLIA, ONE_USDC, 0),
        leg(ARBITRUM_SEPOLIA, i128::MAX, i128::MAX - 1),
    ];

    s.router.withdraw(
        &address(&s.env, SPIKE_OWNER),
        &0,
        &string(&s.env, SPIKE_OWNER),
        &legs,
    );

    assert_eq!(s.transmitter.sent().len(), 3);
}

#[test]
fn each_leg_sends_exactly_one_message_to_ray_factory_on_its_chain() {
    let s = setup();
    s.env.mock_all_auths();
    let owner = address(&s.env, SPIKE_OWNER);
    let recipient = string(&s.env, SPIKE_OWNER);
    let legs = vec![
        &s.env,
        leg(BASE_SEPOLIA, 25 * ONE_USDC, 3250),
        leg(ARBITRUM_SEPOLIA, 2 * ONE_USDC, 312),
        leg(ARC_TESTNET, ONE_USDC, 0),
    ];

    s.router.withdraw(&owner, &1, &recipient, &legs);

    assert_eq!(
        s.env.events().all().filter_by_contract(&s.router.address),
        legs.iter()
            .map(|leg| {
                LegSent {
                    owner: owner.clone(),
                    index: 1,
                    domain: leg.domain,
                    amount: leg.amount,
                    max_fee: leg.max_fee,
                    recipient: recipient.clone(),
                }
                .to_xdr(&s.env, &s.router.address)
            })
            .collect::<std::vec::Vec<_>>()
    );

    let sent = s.transmitter.sent();
    assert_eq!(sent.len(), legs.len());
    for (message, leg) in sent.iter().zip(legs.iter()) {
        assert_eq!(message.caller, s.router.address);
        assert_eq!(message.destination_domain, leg.domain);
        assert_eq!(message.recipient, BytesN::from_array(&s.env, &RAY_FACTORY));
        assert_eq!(
            message.destination_caller,
            BytesN::from_array(&s.env, &[0; 32])
        );
        assert_eq!(message.min_finality_threshold, 2000);
        assert_eq!(
            message.message_body.iter().collect::<std::vec::Vec<u8>>(),
            body_of_one_leg(1, leg)
        );
    }
}

fn body_of_one_leg(index: u32, leg: Leg) -> std::vec::Vec<u8> {
    let s = setup();
    s.env.mock_all_auths();
    s.router.withdraw(
        &address(&s.env, SPIKE_OWNER),
        &index,
        &string(&s.env, SPIKE_OWNER),
        &vec![&s.env, leg],
    );
    s.transmitter
        .sent()
        .get_unchecked(0)
        .message_body
        .iter()
        .collect()
}

#[test]
fn every_message_body_matches_the_shared_vectors() {
    let vectors: serde_json::Value =
        serde_json::from_str(include_str!("../../../../test-vectors.json")).unwrap();
    let bodies = vectors["bodies"].as_array().unwrap();
    assert!(!bodies.is_empty());

    for vector in bodies {
        let s = setup();
        s.env.mock_all_auths();
        let text = |field: &str| vector[field].as_str().unwrap();
        let amount: i128 = text("amount").parse().unwrap();
        let max_fee: i128 = text("maxFee").parse().unwrap();

        s.router.withdraw(
            &address(&s.env, text("owner")),
            &u32::try_from(vector["index"].as_u64().unwrap()).unwrap(),
            &string(&s.env, text("recipient")),
            &vec![&s.env, leg(BASE_SEPOLIA, amount, max_fee)],
        );

        let sent = s.transmitter.sent();
        assert_eq!(sent.len(), 1);
        assert_eq!(
            sent.get_unchecked(0).message_body,
            Bytes::from_slice(&s.env, &hex(text("body"))),
            "{vector}"
        );
    }
}

#[test]
fn ray_factory_is_the_address_in_the_shared_vectors() {
    let vectors: serde_json::Value =
        serde_json::from_str(include_str!("../../../../test-vectors.json")).unwrap();
    let factory = hex(vectors["factory"].as_str().unwrap());

    assert_eq!(RAY_FACTORY[..12], [0; 12]);
    assert_eq!(RAY_FACTORY[12..], factory[..]);
}

fn hex(s: &str) -> std::vec::Vec<u8> {
    let s = s.strip_prefix("0x").unwrap();
    (0..s.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&s[i..i + 2], 16).unwrap())
        .collect()
}
