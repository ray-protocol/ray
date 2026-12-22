use soroban_sdk::{Bytes, BytesN, Env};

use crate::constants::WALLET_ID_TAG;

pub fn wallet_salt(env: &Env, owner_key: &BytesN<32>, index: u32) -> BytesN<32> {
    let mut preimage = Bytes::from_slice(env, WALLET_ID_TAG);
    preimage.append(&owner_key.clone().into());
    preimage.extend_from_array(&index.to_be_bytes());
    let hash = env.crypto().keccak256(&preimage).to_array();
    let mut salt = [0u8; 32];
    salt[..16].copy_from_slice(&hash[..16]);
    BytesN::from_array(env, &salt)
}
