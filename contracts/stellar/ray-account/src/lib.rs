#![no_std]

use soroban_sdk::{Address, Env, MuxedAddress, contract, contractimpl, token::TokenClient};

pub const RAY_CONTROLLER: &str = "CDFFX6EMWSO2IS3HJIGRYRGW4GFJBLOUXQW76PRY44NXWL4DJ2TJTNM5";
pub const USDC: &str = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";

#[contract]
pub struct RayAccount;

#[contractimpl]
impl RayAccount {
    pub fn pay(env: Env, to: MuxedAddress, amount: i128) {
        Address::from_str(&env, RAY_CONTROLLER).require_auth();
        TokenClient::new(&env, &Address::from_str(&env, USDC)).transfer(
            &env.current_contract_address(),
            &to,
            &amount,
        );
    }
}
