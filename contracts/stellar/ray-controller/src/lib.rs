#![no_std]

mod clients;
mod constants;
mod owner;
mod wallet;

pub use clients::{Leg, RayAccountInterface, RayRouterInterface};
pub use constants::{
    CCTP_FORWARDER, MIN_STELLAR_LEG_AMOUNT, RAY_ACCOUNT_WASM_HASH, RAY_ROUTER, USDC,
};

use clients::{RayAccountClient, RayRouterClient};
use owner::owner_key;
use wallet::wallet_salt;

use soroban_sdk::{
    Address, BytesN, ContractExecutable, Env, MuxedAddress, String, Vec, contract, contracterror,
    contractevent, contractimpl, contracttype, token::TokenClient,
};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
#[repr(u32)]
pub enum Error {
    OwnerNotAnAccount = 1,
    RecipientNotAStellarAddress = 2,
    RecipientIsUsdc = 3,
    RecipientIsCctpForwarder = 4,
    NothingToWithdraw = 5,
}

#[contracttype]
#[derive(Copy, Clone, Debug, Eq, PartialEq)]
pub enum StellarLegFailure {
    BelowMinimum,
    AboveBalance,
    TransferFailed,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct StellarLegSent {
    #[topic]
    pub owner: Address,
    #[topic]
    pub index: u32,
    pub amount: i128,
    pub recipient: String,
}

#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct StellarLegFailed {
    #[topic]
    pub owner: Address,
    #[topic]
    pub index: u32,
    pub amount: i128,
    pub balance: i128,
    pub recipient: String,
    pub reason: StellarLegFailure,
}

#[contract]
pub struct RayController;

#[contractimpl]
impl RayController {
    pub fn withdraw(
        env: Env,
        owner: Address,
        index: u32,
        recipient: String,
        stellar_amount: i128,
        legs: Vec<Leg>,
    ) -> Result<(), Error> {
        owner.require_auth();
        let key = owner_key(&owner).ok_or(Error::OwnerNotAnAccount)?;
        let to = check_recipient(&env, &recipient)?;
        if stellar_amount == 0 && legs.is_empty() {
            return Err(Error::NothingToWithdraw);
        }

        if stellar_amount != 0 {
            let account = receiving_address(&env, &key, index);
            let leg = StellarLeg {
                owner: &owner,
                index,
                recipient: &recipient,
                amount: stellar_amount,
            };
            match pay(&env, &account, &to, stellar_amount) {
                Ok(()) => leg.sent(&env),
                Err((reason, balance)) => leg.failed(&env, reason, balance),
            }
        }

        if !legs.is_empty() {
            RayRouterClient::new(&env, &Address::from_str(&env, RAY_ROUTER))
                .withdraw(&owner, &index, &recipient, &legs);
        }
        Ok(())
    }
}

struct StellarLeg<'a> {
    owner: &'a Address,
    index: u32,
    recipient: &'a String,
    amount: i128,
}

impl StellarLeg<'_> {
    fn sent(&self, env: &Env) {
        StellarLegSent {
            owner: self.owner.clone(),
            index: self.index,
            amount: self.amount,
            recipient: self.recipient.clone(),
        }
        .publish(env);
    }

    fn failed(&self, env: &Env, reason: StellarLegFailure, balance: i128) {
        StellarLegFailed {
            owner: self.owner.clone(),
            index: self.index,
            amount: self.amount,
            balance,
            recipient: self.recipient.clone(),
            reason,
        }
        .publish(env);
    }
}

fn receiving_address(env: &Env, key: &BytesN<32>, index: u32) -> Address {
    let deployer = env
        .deployer()
        .with_current_contract(wallet_salt(env, key, index));
    let address = deployer.deployed_address();
    if address.exists() {
        return address;
    }
    deployer.deploy_contract(
        ContractExecutable::Wasm(BytesN::from_array(env, &RAY_ACCOUNT_WASM_HASH)),
        (),
    )
}

fn pay(
    env: &Env,
    account: &Address,
    to: &MuxedAddress,
    amount: i128,
) -> Result<(), (StellarLegFailure, i128)> {
    let balance = TokenClient::new(env, &Address::from_str(env, USDC)).balance(account);
    if amount < MIN_STELLAR_LEG_AMOUNT {
        return Err((StellarLegFailure::BelowMinimum, balance));
    }
    if amount > balance {
        return Err((StellarLegFailure::AboveBalance, balance));
    }
    match RayAccountClient::new(env, account).try_pay(to, &amount) {
        Ok(Ok(())) => Ok(()),
        _ => Err((StellarLegFailure::TransferFailed, balance)),
    }
}

fn check_recipient(env: &Env, recipient: &String) -> Result<MuxedAddress, Error> {
    let bytes = recipient.to_bytes();
    if !matches!(bytes.first(), Some(b'G' | b'C' | b'M')) {
        return Err(Error::RecipientNotAStellarAddress);
    }
    let to = MuxedAddress::from_string_bytes(&bytes);
    let address = to.address();
    if address == Address::from_str(env, USDC) {
        return Err(Error::RecipientIsUsdc);
    }
    if address == Address::from_str(env, CCTP_FORWARDER) {
        return Err(Error::RecipientIsCctpForwarder);
    }
    Ok(to)
}
