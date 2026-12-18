#![no_std]

mod body;
mod constants;
mod message_transmitter;
mod owner;

pub use constants::{CCTP_FORWARDER, MESSAGE_TRANSMITTER, RAY_FACTORY, USDC};
pub use message_transmitter::{MessageTransmitter, MessageTransmitterClient};
pub use owner::owner_key;

use body::leg_body;
use constants::{FINALIZED_THRESHOLD, MAX_LEGS, MIN_LEG_AMOUNT, RAY_DOMAINS};

use soroban_sdk::{
    Address, Bytes, BytesN, Env, MuxedAddress, String, Vec, contract, contracterror, contractevent,
    contractimpl, contracttype,
};

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Leg {
    pub domain: u32,
    pub amount: i128,
    pub max_fee: i128,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    OwnerNotAnAccount = 1,
    RecipientNotAStellarAddress = 2,
    RecipientIsUsdc = 3,
    RecipientIsCctpForwarder = 4,
    NoLegs = 5,
    TooManyLegs = 6,
    UnknownDomain = 7,
    DuplicateDomain = 8,
    AmountBelowMinimum = 9,
    MaxFeeOutOfRange = 10,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct LegSent {
    #[topic]
    pub owner: Address,
    #[topic]
    pub index: u32,
    pub domain: u32,
    pub amount: i128,
    pub max_fee: i128,
    pub recipient: String,
}

#[contract]
pub struct RayRouter;

#[contractimpl]
impl RayRouter {
    pub fn withdraw(
        env: Env,
        owner: Address,
        index: u32,
        recipient: String,
        legs: Vec<Leg>,
    ) -> Result<(), Error> {
        owner.require_auth();
        let key = owner_key(&owner).ok_or(Error::OwnerNotAnAccount)?;
        let recipient_bytes = check_recipient(&env, &recipient)?;
        check_legs(&legs)?;

        let transmitter =
            MessageTransmitterClient::new(&env, &Address::from_str(&env, MESSAGE_TRANSMITTER));
        let ray_factory = BytesN::from_array(&env, &RAY_FACTORY);
        let anyone = BytesN::from_array(&env, &[0; 32]);
        for leg in legs.iter() {
            transmitter.send_message(
                &env.current_contract_address(),
                &leg.domain,
                &ray_factory,
                &anyone,
                &FINALIZED_THRESHOLD,
                &leg_body(&env, &key, index, leg.amount, leg.max_fee, &recipient_bytes),
            );
            LegSent {
                owner: owner.clone(),
                index,
                domain: leg.domain,
                amount: leg.amount,
                max_fee: leg.max_fee,
                recipient: recipient.clone(),
            }
            .publish(&env);
        }
        Ok(())
    }
}

fn check_recipient(env: &Env, recipient: &String) -> Result<Bytes, Error> {
    let bytes = recipient.to_bytes();
    if !matches!(bytes.first(), Some(b'G' | b'C' | b'M')) {
        return Err(Error::RecipientNotAStellarAddress);
    }
    let address = MuxedAddress::from_string_bytes(&bytes).address();
    if address == Address::from_str(env, USDC) {
        return Err(Error::RecipientIsUsdc);
    }
    if address == Address::from_str(env, CCTP_FORWARDER) {
        return Err(Error::RecipientIsCctpForwarder);
    }
    Ok(bytes)
}

fn check_legs(legs: &Vec<Leg>) -> Result<(), Error> {
    if legs.is_empty() {
        return Err(Error::NoLegs);
    }
    if legs.len() > MAX_LEGS {
        return Err(Error::TooManyLegs);
    }
    for (i, leg) in legs.iter().enumerate() {
        if !RAY_DOMAINS.contains(&leg.domain) {
            return Err(Error::UnknownDomain);
        }
        if legs
            .iter()
            .take(i)
            .any(|earlier| earlier.domain == leg.domain)
        {
            return Err(Error::DuplicateDomain);
        }
        if leg.amount < MIN_LEG_AMOUNT {
            return Err(Error::AmountBelowMinimum);
        }
        if leg.max_fee < 0 || leg.max_fee >= leg.amount {
            return Err(Error::MaxFeeOutOfRange);
        }
    }
    Ok(())
}
