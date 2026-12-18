use soroban_sdk::{Bytes, BytesN, Env, unwrap::UnwrapOptimized};

use crate::constants::BODY_VERSION;

pub fn leg_body(
    env: &Env,
    owner_key: &BytesN<32>,
    index: u32,
    amount: i128,
    max_fee: i128,
    recipient: &Bytes,
) -> Bytes {
    let mut body = Bytes::from_array(env, &[BODY_VERSION]);
    body.append(&owner_key.clone().into());
    body.extend_from_array(&index.to_be_bytes());
    body.extend_from_array(&uint256(amount));
    body.extend_from_array(&uint256(max_fee));
    body.append(recipient);
    body
}

fn uint256(value: i128) -> [u8; 32] {
    let mut word = [0u8; 32];
    word[16..].copy_from_slice(&u128::try_from(value).unwrap_optimized().to_be_bytes());
    word
}
