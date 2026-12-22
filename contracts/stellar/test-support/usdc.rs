use std::rc::Rc;

use soroban_sdk::{
    Address, Bytes, Env,
    testutils::Ledger as _,
    token::{StellarAssetClient, TokenClient},
    xdr::{
        AccountEntry, AccountEntryExt, AccountId, AlphaNum4, Asset, AssetCode4, LedgerEntry,
        LedgerEntryData, LedgerEntryExt, LedgerKey, LedgerKeyAccount, Limits, SequenceNumber,
        Thresholds, WriteXdr,
    },
};

const TESTNET: &[u8] = b"Test SDF Network ; September 2015";
const USDC_ISSUER: &str = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";

pub fn testnet_env() -> Env {
    let env = Env::default();
    let passphrase = Bytes::from_slice(&env, TESTNET);
    env.ledger()
        .set_network_id(env.crypto().sha256(&passphrase).to_array());
    env
}

pub fn testnet_usdc(env: &Env) -> (TokenClient<'static>, StellarAssetClient<'static>) {
    let issuer: AccountId = USDC_ISSUER.parse().unwrap();
    add_account(env, &issuer);
    let asset = Asset::CreditAlphanum4(AlphaNum4 {
        asset_code: AssetCode4(*b"USDC"),
        issuer,
    });
    let serialized = Bytes::from_slice(env, &asset.to_xdr(Limits::none()).unwrap());
    let id: Address = env.deployer().with_stellar_asset(serialized).deploy();
    (
        TokenClient::new(env, &id),
        StellarAssetClient::new(env, &id),
    )
}

pub fn add_account(env: &Env, account_id: &AccountId) {
    let key = Rc::new(LedgerKey::Account(LedgerKeyAccount {
        account_id: account_id.clone(),
    }));
    let entry = Rc::new(LedgerEntry {
        data: LedgerEntryData::Account(AccountEntry {
            account_id: account_id.clone(),
            balance: 0,
            flags: 0,
            home_domain: Default::default(),
            inflation_dest: None,
            num_sub_entries: 0,
            seq_num: SequenceNumber(0),
            thresholds: Thresholds([1; 4]),
            signers: Default::default(),
            ext: AccountEntryExt::V0,
        }),
        last_modified_ledger_seq: 0,
        ext: LedgerEntryExt::V0,
    });
    env.host().add_ledger_entry(&key, &entry, None).unwrap();
}
