use soroban_sdk::{Address, BytesN, address_payload::AddressPayload};

/// The Owner's 32-byte ed25519 public key: the `owner` from which RayFactory and the SDK derive
/// every Wallet ID and Receiving address.
///
/// `None` if `owner` isn't a G… account, because only a Stellar wallet account can be an Owner.
pub fn owner_key(owner: &Address) -> Option<BytesN<32>> {
    match owner.to_payload()? {
        AddressPayload::AccountIdPublicKeyEd25519(key) => Some(key),
        AddressPayload::ContractIdHash(_) => None,
    }
}
