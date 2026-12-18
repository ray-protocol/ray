use soroban_sdk::{Address, Bytes, BytesN, Env, contractclient};

#[contractclient(name = "MessageTransmitterClient")]
pub trait MessageTransmitter {
    fn send_message(
        env: Env,
        caller: Address,
        destination_domain: u32,
        recipient: BytesN<32>,
        destination_caller: BytesN<32>,
        min_finality_threshold: u32,
        message_body: Bytes,
    );
}
