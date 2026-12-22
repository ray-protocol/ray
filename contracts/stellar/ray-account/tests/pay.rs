#[path = "../../test-support/usdc.rs"]
mod usdc;

use ray_account::{RAY_CONTROLLER, RayAccount, RayAccountClient, USDC};
use soroban_sdk::{
    Address, Env, IntoVal, MuxedAddress,
    testutils::{Address as _, MockAuth, MockAuthInvoke},
    token::TokenClient,
};

const ONE_USDC: i128 = 10_000_000;

struct Setup<'a> {
    env: Env,
    account: RayAccountClient<'a>,
    usdc: TokenClient<'a>,
    controller: Address,
}

fn setup() -> Setup<'static> {
    let env = usdc::testnet_env();
    let (usdc, admin) = usdc::testnet_usdc(&env);
    let account_id = env.register(RayAccount, ());
    env.mock_all_auths();
    admin.mint(&account_id, &(5 * ONE_USDC));
    env.set_auths(&[]);
    Setup {
        account: RayAccountClient::new(&env, &account_id),
        controller: Address::from_str(&env, RAY_CONTROLLER),
        usdc,
        env,
    }
}

fn pay_as(s: &Setup, caller: &Address, to: &MuxedAddress, amount: i128) -> bool {
    let invoke = MockAuthInvoke {
        contract: &s.account.address,
        fn_name: "pay",
        args: (to.clone(), amount).into_val(&s.env),
        sub_invokes: &[],
    };
    s.account
        .mock_auths(&[MockAuth {
            address: caller,
            invoke: &invoke,
        }])
        .try_pay(to, &amount)
        .is_ok()
}

#[test]
fn ray_controller_pays_the_exact_amount_in_usdc() {
    let s = setup();
    let recipient = Address::generate(&s.env);
    let to: MuxedAddress = recipient.clone().into();
    let amount = 2 * ONE_USDC + 1;

    assert!(pay_as(&s, &s.controller, &to, amount));

    assert_eq!(s.usdc.balance(&recipient), amount);
    assert_eq!(s.usdc.balance(&s.account.address), 3 * ONE_USDC - 1);
}

#[test]
fn nobody_else_can_make_it_pay() {
    let s = setup();
    let someone = Address::generate(&s.env);
    let to: MuxedAddress = someone.clone().into();

    assert!(!pay_as(&s, &someone, &to, ONE_USDC));
    assert_eq!(s.usdc.balance(&someone), 0);
    assert_eq!(s.usdc.balance(&s.account.address), 5 * ONE_USDC);
}

#[test]
fn it_cannot_pay_without_any_approval() {
    let s = setup();
    let to: MuxedAddress = Address::generate(&s.env).into();

    let result = s.account.try_pay(&to, &ONE_USDC);

    assert!(result.is_err(), "{result:?}");
    assert_eq!(s.usdc.balance(&s.account.address), 5 * ONE_USDC);
}

#[test]
fn testnet_usdc_is_the_usdc_it_pays_with() {
    let env = usdc::testnet_env();
    let (token, _) = usdc::testnet_usdc(&env);

    assert_eq!(token.address, Address::from_str(&env, USDC));
}
