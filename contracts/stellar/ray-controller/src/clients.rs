use soroban_sdk::{Address, Env, MuxedAddress, String, Vec, contractclient, contracttype};

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Leg {
    pub domain: u32,
    pub amount: i128,
    pub max_fee: i128,
}

#[contractclient(name = "RayRouterClient")]
pub trait RayRouterInterface {
    fn withdraw(env: Env, owner: Address, index: u32, recipient: String, legs: Vec<Leg>);
}

#[contractclient(name = "RayAccountClient")]
pub trait RayAccountInterface {
    fn pay(env: Env, to: MuxedAddress, amount: i128);
}
