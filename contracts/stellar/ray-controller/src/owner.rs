use soroban_sdk::{Address, BytesN, address_payload::AddressPayload};

pub fn owner_key(owner: &Address) -> Option<BytesN<32>> {
    match owner.to_payload()? {
        AddressPayload::AccountIdPublicKeyEd25519(key) => Some(key),
        AddressPayload::ContractIdHash(_) => None,
    }
}
