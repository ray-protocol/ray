use ray_router::owner_key;
use soroban_sdk::{Address, BytesN, Env};

#[test]
fn owner_key_matches_every_owner_in_the_shared_vectors() {
    let vectors: serde_json::Value =
        serde_json::from_str(include_str!("../../../../test-vectors.json")).unwrap();
    let wallets = vectors["wallets"].as_array().unwrap();
    assert!(!wallets.is_empty());
    let env = Env::default();

    for wallet in wallets {
        let owner = Address::from_str(&env, wallet["owner"].as_str().unwrap());
        let expected = BytesN::from_array(&env, &hex32(wallet["ownerKey"].as_str().unwrap()));

        assert_eq!(owner_key(&owner), Some(expected), "{}", wallet["owner"]);
    }
}

#[test]
fn a_contract_address_has_no_owner_key() {
    let env = Env::default();
    let usdc = Address::from_str(
        &env,
        "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
    );

    assert_eq!(owner_key(&usdc), None);
}

fn hex32(s: &str) -> [u8; 32] {
    let s = s.strip_prefix("0x").unwrap();
    let mut out = [0u8; 32];
    for (i, byte) in out.iter_mut().enumerate() {
        *byte = u8::from_str_radix(&s[2 * i..2 * i + 2], 16).unwrap();
    }
    out
}
