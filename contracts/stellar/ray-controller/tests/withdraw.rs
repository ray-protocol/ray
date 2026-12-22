#[path = "../../test-support/usdc.rs"]
mod usdc;

use ray_account::RAY_CONTROLLER;
use ray_controller::{
    CCTP_FORWARDER, Error, Leg, RAY_ACCOUNT_WASM_HASH, RAY_ROUTER, RayController,
    RayControllerClient, StellarLegFailed, StellarLegFailure, StellarLegSent, USDC,
};
use ray_router::{LegSent, MESSAGE_TRANSMITTER, MessageTransmitter};
use soroban_sdk::{
    Address, Bytes, BytesN, Env, Event, IntoVal, String, Symbol, Vec, contract, contractimpl,
    symbol_short,
    testutils::{Address as _, AuthorizedFunction, AuthorizedInvocation, Events as _},
    token::{StellarAssetClient, TokenClient},
    vec,
};

const RAY_ACCOUNT_WASM: &[u8] = include_bytes!("../../ray-account/ray_account.wasm");
const SPIKE_OWNER: &str = "GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP";
const ONE_USDC: i128 = 10_000_000;
const BASE_SEPOLIA: u32 = 6;
const ARC_TESTNET: u32 = 26;

#[contract]
pub struct FakeMessageTransmitter;

#[contractimpl]
impl MessageTransmitter for FakeMessageTransmitter {
    fn send_message(
        env: Env,
        caller: Address,
        destination_domain: u32,
        _recipient: BytesN<32>,
        _destination_caller: BytesN<32>,
        _min_finality_threshold: u32,
        _message_body: Bytes,
    ) {
        caller.require_auth();
        let mut sent = FakeMessageTransmitter::sent(env.clone());
        sent.push_back(destination_domain);
        env.storage().instance().set(&symbol_short!("sent"), &sent);
    }
}

#[contractimpl]
impl FakeMessageTransmitter {
    pub fn sent(env: Env) -> Vec<u32> {
        env.storage()
            .instance()
            .get(&symbol_short!("sent"))
            .unwrap_or(Vec::new(&env))
    }
}

struct Setup<'a> {
    env: Env,
    controller: RayControllerClient<'a>,
    transmitter: FakeMessageTransmitterClient<'a>,
    usdc: TokenClient<'a>,
    usdc_admin: StellarAssetClient<'a>,
}

fn setup() -> Setup<'static> {
    let env = usdc::testnet_env();
    let (usdc, usdc_admin) = usdc::testnet_usdc(&env);
    env.deployer().upload_contract_wasm(RAY_ACCOUNT_WASM);
    let transmitter_id = Address::from_str(&env, MESSAGE_TRANSMITTER);
    env.register_at(&transmitter_id, FakeMessageTransmitter, ());
    env.register_at(
        &Address::from_str(&env, RAY_ROUTER),
        ray_router::RayRouter,
        (),
    );
    let controller_id = Address::from_str(&env, RAY_CONTROLLER);
    env.register_at(&controller_id, RayController, ());
    Setup {
        controller: RayControllerClient::new(&env, &controller_id),
        transmitter: FakeMessageTransmitterClient::new(&env, &transmitter_id),
        usdc,
        usdc_admin,
        env,
    }
}

pub fn trusting_account(env: &Env, usdc: &StellarAssetClient, strkey: &str) -> Address {
    usdc::add_account(env, &strkey.parse().unwrap());
    let account = Address::from_str(env, strkey);
    env.mock_all_auths();
    usdc.trust(&account);
    account
}

fn vectors() -> serde_json::Value {
    serde_json::from_str(include_str!("../../../../test-vectors.json")).unwrap()
}

fn spike_wallet(env: &Env, index: usize) -> Address {
    Address::from_str(
        env,
        vectors()["wallets"][index]["stellarReceivingAddress"]
            .as_str()
            .unwrap(),
    )
}

fn fund(s: &Setup, account: &Address, amount: i128) {
    s.env.mock_all_auths();
    s.usdc_admin.mint(account, &amount);
}

fn string(env: &Env, s: &str) -> String {
    String::from_str(env, s)
}

fn evm_leg(domain: u32) -> Leg {
    Leg {
        domain,
        amount: 1_000_000,
        max_fee: 0,
    }
}

fn no_legs(env: &Env) -> Vec<Leg> {
    Vec::new(env)
}

#[test]
fn ray_account_wasm_hash_is_the_hash_of_the_committed_wasm() {
    let env = Env::default();

    assert_eq!(
        env.deployer().upload_contract_wasm(RAY_ACCOUNT_WASM),
        BytesN::from_array(&env, &RAY_ACCOUNT_WASM_HASH)
    );
}

#[test]
fn ray_controller_id_comes_from_ray_routers_deployer_and_salt_2() {
    let env = usdc::testnet_env();
    let deployer = Address::from_str(
        &env,
        "GBHIIKBWTOTNFFBMZLRY7MT7OOXQWUAEZSXK5QX7TUVZKECXHSVVDSGF",
    );
    let mut salt = [0u8; 32];
    salt[31] = 2;

    let id = env
        .deployer()
        .with_address(deployer, BytesN::from_array(&env, &salt))
        .deployed_address();

    assert_eq!(id, Address::from_str(&env, RAY_CONTROLLER));
    assert_eq!(
        id,
        Address::from_str(&env, vectors()["rayController"].as_str().unwrap())
    );
}

#[test]
fn the_first_stellar_leg_deploys_the_receiving_address_and_pays_the_exact_amount() {
    let s = setup();
    let account = spike_wallet(&s.env, 0);
    let recipient = Address::generate(&s.env);
    fund(&s, &account, 5 * ONE_USDC);
    assert!(!account.exists());

    s.controller.withdraw(
        &Address::from_str(&s.env, SPIKE_OWNER),
        &0,
        &recipient.to_string(),
        &(2 * ONE_USDC + 1),
        &no_legs(&s.env),
    );
    let events = s
        .env
        .events()
        .all()
        .filter_by_contract(&s.controller.address);

    assert!(account.exists());
    assert_eq!(s.usdc.balance(&recipient), 2 * ONE_USDC + 1);
    assert_eq!(s.usdc.balance(&account), 3 * ONE_USDC - 1);
    assert_eq!(
        events,
        std::vec![
            StellarLegSent {
                owner: Address::from_str(&s.env, SPIKE_OWNER),
                index: 0,
                amount: 2 * ONE_USDC + 1,
                recipient: recipient.to_string(),
            }
            .to_xdr(&s.env, &s.controller.address)
        ]
    );
}

#[test]
fn a_later_stellar_leg_pays_from_the_same_receiving_address() {
    let s = setup();
    let owner = Address::from_str(&s.env, SPIKE_OWNER);
    let account = spike_wallet(&s.env, 1);
    let recipient = Address::generate(&s.env);
    fund(&s, &account, 5 * ONE_USDC);

    s.controller.withdraw(
        &owner,
        &1,
        &recipient.to_string(),
        &ONE_USDC,
        &no_legs(&s.env),
    );
    s.controller.withdraw(
        &owner,
        &1,
        &recipient.to_string(),
        &(4 * ONE_USDC),
        &no_legs(&s.env),
    );

    assert_eq!(s.usdc.balance(&recipient), 5 * ONE_USDC);
    assert_eq!(s.usdc.balance(&account), 0);
}

#[test]
fn every_receiving_address_it_deploys_is_the_one_in_the_shared_vectors() {
    let wallets = vectors()["wallets"].as_array().unwrap().clone();
    assert!(!wallets.is_empty());

    for wallet in wallets {
        let s = setup();
        let account =
            Address::from_str(&s.env, wallet["stellarReceivingAddress"].as_str().unwrap());
        let recipient = Address::generate(&s.env);
        fund(&s, &account, ONE_USDC);

        s.controller.withdraw(
            &Address::from_str(&s.env, wallet["owner"].as_str().unwrap()),
            &u32::try_from(wallet["index"].as_u64().unwrap()).unwrap(),
            &recipient.to_string(),
            &ONE_USDC,
            &no_legs(&s.env),
        );

        assert!(account.exists(), "{wallet}");
        assert_eq!(s.usdc.balance(&recipient), ONE_USDC, "{wallet}");
        assert_eq!(s.usdc.balance(&account), 0, "{wallet}");
    }
}

#[test]
fn withdraw_needs_the_owners_authorization() {
    let s = setup();
    let account = spike_wallet(&s.env, 0);
    fund(&s, &account, ONE_USDC);
    s.env.set_auths(&[]);

    let result = s.controller.try_withdraw(
        &Address::from_str(&s.env, SPIKE_OWNER),
        &0,
        &Address::generate(&s.env).to_string(),
        &ONE_USDC,
        &no_legs(&s.env),
    );

    assert!(matches!(result, Err(Err(_))), "{result:?}");
    assert!(!account.exists());
    assert_eq!(s.usdc.balance(&account), ONE_USDC);
}

#[test]
fn one_approval_by_the_owner_covers_the_stellar_leg_and_ray_routers_evm_legs() {
    let s = setup();
    let owner = Address::from_str(&s.env, SPIKE_OWNER);
    let recipient = string(&s.env, SPIKE_OWNER);
    let legs = vec![&s.env, evm_leg(BASE_SEPOLIA)];
    s.env.mock_all_auths();

    s.controller
        .withdraw(&owner, &2, &recipient, &ONE_USDC, &legs);

    assert_eq!(
        s.env.auths(),
        std::vec![(
            owner.clone(),
            AuthorizedInvocation {
                function: AuthorizedFunction::Contract((
                    s.controller.address.clone(),
                    Symbol::new(&s.env, "withdraw"),
                    (
                        owner.clone(),
                        2u32,
                        recipient.clone(),
                        ONE_USDC,
                        legs.clone()
                    )
                        .into_val(&s.env),
                )),
                sub_invocations: std::vec![AuthorizedInvocation {
                    function: AuthorizedFunction::Contract((
                        Address::from_str(&s.env, RAY_ROUTER),
                        Symbol::new(&s.env, "withdraw"),
                        (owner, 2u32, recipient, legs).into_val(&s.env),
                    )),
                    sub_invocations: std::vec![],
                }],
            }
        )]
    );
}

#[test]
fn evm_legs_go_through_ray_router_with_the_same_owner_number_and_recipient() {
    let s = setup();
    let owner = Address::from_str(&s.env, SPIKE_OWNER);
    let recipient = string(&s.env, SPIKE_OWNER);
    s.env.mock_all_auths();

    s.controller.withdraw(
        &owner,
        &1,
        &recipient,
        &0,
        &vec![&s.env, evm_leg(BASE_SEPOLIA), evm_leg(ARC_TESTNET)],
    );

    let router_events = s
        .env
        .events()
        .all()
        .filter_by_contract(&Address::from_str(&s.env, RAY_ROUTER));
    let controller_events = s
        .env
        .events()
        .all()
        .filter_by_contract(&s.controller.address);

    assert_eq!(
        router_events,
        [BASE_SEPOLIA, ARC_TESTNET]
            .map(|domain| LegSent {
                owner: owner.clone(),
                index: 1,
                domain,
                amount: 1_000_000,
                max_fee: 0,
                recipient: recipient.clone(),
            }
            .to_xdr(&s.env, &Address::from_str(&s.env, RAY_ROUTER)))
            .to_vec()
    );
    assert_eq!(controller_events, std::vec![]);
    assert_eq!(
        s.transmitter.sent(),
        vec![&s.env, BASE_SEPOLIA, ARC_TESTNET]
    );
    assert!(!spike_wallet(&s.env, 1).exists());
}

#[test]
fn a_failing_stellar_leg_emits_its_failure_and_the_evm_legs_still_run() {
    for (amount, balance, recipient_is_an_account, reason) in [
        (
            ONE_USDC - 1,
            5 * ONE_USDC,
            false,
            StellarLegFailure::BelowMinimum,
        ),
        (
            -ONE_USDC,
            5 * ONE_USDC,
            false,
            StellarLegFailure::BelowMinimum,
        ),
        (
            5 * ONE_USDC + 1,
            5 * ONE_USDC,
            false,
            StellarLegFailure::AboveBalance,
        ),
        (ONE_USDC, 0, false, StellarLegFailure::AboveBalance),
        (
            ONE_USDC,
            5 * ONE_USDC,
            true,
            StellarLegFailure::TransferFailed,
        ),
    ] {
        let s = setup();
        let owner = Address::from_str(&s.env, SPIKE_OWNER);
        let account = spike_wallet(&s.env, 0);
        fund(&s, &account, balance);
        let recipient = if recipient_is_an_account {
            string(&s.env, SPIKE_OWNER)
        } else {
            Address::generate(&s.env).to_string()
        };

        s.controller.withdraw(
            &owner,
            &0,
            &recipient,
            &amount,
            &vec![&s.env, evm_leg(BASE_SEPOLIA), evm_leg(ARC_TESTNET)],
        );
        let events = s
            .env
            .events()
            .all()
            .filter_by_contract(&s.controller.address);
        let router_events = s
            .env
            .events()
            .all()
            .filter_by_contract(&Address::from_str(&s.env, RAY_ROUTER));

        assert_eq!(s.usdc.balance(&account), balance, "{reason:?}");
        assert_eq!(
            events,
            std::vec![
                StellarLegFailed {
                    owner: owner.clone(),
                    index: 0,
                    amount,
                    balance,
                    recipient: recipient.clone(),
                    reason,
                }
                .to_xdr(&s.env, &s.controller.address)
            ],
            "{reason:?}"
        );
        assert_eq!(
            router_events,
            [BASE_SEPOLIA, ARC_TESTNET]
                .map(|domain| LegSent {
                    owner: owner.clone(),
                    index: 0,
                    domain,
                    amount: 1_000_000,
                    max_fee: 0,
                    recipient: recipient.clone(),
                }
                .to_xdr(&s.env, &Address::from_str(&s.env, RAY_ROUTER)))
                .to_vec(),
            "{reason:?}"
        );
        assert_eq!(
            s.transmitter.sent(),
            vec![&s.env, BASE_SEPOLIA, ARC_TESTNET],
            "{reason:?}"
        );
    }
}

#[test]
fn an_owner_withdraws_only_from_its_own_receiving_address() {
    let s = setup();
    let other_owners_account = spike_wallet(&s.env, 0);
    let own_account = Address::from_str(
        &s.env,
        vectors()["wallets"][3]["stellarReceivingAddress"]
            .as_str()
            .unwrap(),
    );
    fund(&s, &other_owners_account, ONE_USDC);
    let recipient = Address::generate(&s.env);

    s.controller.withdraw(
        &Address::from_str(&s.env, vectors()["wallets"][3]["owner"].as_str().unwrap()),
        &0,
        &recipient.to_string(),
        &ONE_USDC,
        &no_legs(&s.env),
    );

    assert!(own_account.exists());
    assert!(!other_owners_account.exists());
    assert_eq!(s.usdc.balance(&other_owners_account), ONE_USDC);
    assert_eq!(s.usdc.balance(&recipient), 0);
}

#[test]
fn a_contract_cannot_be_the_owner() {
    let s = setup();
    s.env.mock_all_auths();

    let result = s.controller.try_withdraw(
        &Address::generate(&s.env),
        &0,
        &string(&s.env, SPIKE_OWNER),
        &ONE_USDC,
        &no_legs(&s.env),
    );

    assert_eq!(result, Err(Ok(Error::OwnerNotAnAccount)));
}

#[test]
fn a_withdrawal_with_no_leg_is_refused() {
    let s = setup();
    s.env.mock_all_auths();

    let result = s.controller.try_withdraw(
        &Address::from_str(&s.env, SPIKE_OWNER),
        &0,
        &string(&s.env, SPIKE_OWNER),
        &0,
        &no_legs(&s.env),
    );

    assert_eq!(result, Err(Ok(Error::NothingToWithdraw)));
}

#[test]
fn the_recipient_is_checked_as_ray_router_checks_it() {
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
        (USDC, Error::RecipientIsUsdc),
        (CCTP_FORWARDER, Error::RecipientIsCctpForwarder),
    ] {
        let s = setup();
        let account = spike_wallet(&s.env, 0);
        fund(&s, &account, ONE_USDC);

        let result = s.controller.try_withdraw(
            &Address::from_str(&s.env, SPIKE_OWNER),
            &0,
            &string(&s.env, recipient),
            &ONE_USDC,
            &no_legs(&s.env),
        );

        assert_eq!(result, Err(Ok(error)), "{recipient}");
        assert_eq!(s.usdc.balance(&account), ONE_USDC, "{recipient}");
    }
}

#[test]
fn a_g_or_m_recipient_with_a_usdc_trustline_is_paid_at_its_account() {
    for recipient in [
        SPIKE_OWNER,
        "MAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4AAAAAAAAAAAAA7FUE",
    ] {
        let s = setup();
        let account = spike_wallet(&s.env, 0);
        fund(&s, &account, 2 * ONE_USDC);
        let owner = trusting_account(&s.env, &s.usdc_admin, SPIKE_OWNER);

        s.controller.withdraw(
            &owner,
            &0,
            &string(&s.env, recipient),
            &ONE_USDC,
            &no_legs(&s.env),
        );

        assert_eq!(s.usdc.balance(&owner), ONE_USDC, "{recipient}");
        assert_eq!(s.usdc.balance(&account), ONE_USDC, "{recipient}");
    }
}
