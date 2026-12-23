# Recorded runs

## Dec 23, 2026: the live testnet site, from sign-in to a Withdrawal from 4 chains

Ray ran on its testnet hosts on Dec 23, 2026 between 08:21 and 08:47 UTC, for [issue #57](https://github.com/ray-protocol/ray/issues/57). The Facilitator was `ray-testnet-facilitator` at `https://testnet-facilitator.useray.xyz` and the app was `ray-testnet-app` at `https://testnet-app.useray.xyz`, both deployed from `main` (commit `d99a933`). The Facilitator's Base Sepolia RPC was changed to publicnode during the run ([#66](https://github.com/ray-protocol/ray/pull/66)). The Seller's server was `examples/paid-api` with `@rayprotocol/x402` 0.1.0 and a stock `HTTPFacilitatorClient`, and the Buyer was `examples/buyer` with stock x402 clients. The full payment record is in [`testnet-live.json`](../examples/buyer/results/testnet-live.json).

The Owner `GA4K5TSOLMNU2VD2XC56GI27UUEWVOLV7NYCPVKNCI3L5VFCKQ7QPTK5` signed in at the live app with a Stellar testnet wallet, created Unified Wallets 0 and 1 and an API key, then put Unified Wallet 1, `ray_4xh5sosff2irjcy6nmstriqvmz2u7adc`, and the key in `examples/paid-api/.env`. Its EVM Receiving address is `0x4CE7c2CE88cA777b611B949Bfc27825dd6Cf73bD` and its Stellar Receiving address is [`CAUV7WNGDHXJCFUSLPJPPN4PSWWIPI2NDZDLKKLUM4UMAEEXNHM7C4MZ`](https://stellar.expert/explorer/testnet/contract/CAUV7WNGDHXJCFUSLPJPPN4PSWWIPI2NDZDLKKLUM4UMAEEXNHM7C4MZ).

The Buyer paid 1 USDC on each chain through the live Facilitator:

| Step                 | Chain            | Transaction                                                                                                                    |
| -------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| x402 payment, 1 USDC | Base Sepolia     | [`0x5b56c292…3a6ce`](https://sepolia.basescan.org/tx/0x5b56c292f9f256f64e3c1ca6d659789f2f084e8c2637d20ae0745c821a7aa6ce)       |
| x402 payment, 1 USDC | Arbitrum Sepolia | [`0x7e1cd74e…fd3d`](https://sepolia.arbiscan.io/tx/0x7e1cd74ef853462080a2cdcaa6828eaeb79c611383d3c4a19b1663a215d8fd3d)         |
| x402 payment, 1 USDC | Arc testnet      | [`0xd317daa7…033d`](https://testnet.arcscan.app/tx/0xd317daa736fbbfc5ec2c843631610e897033db317c1dfeac2277d688193d033d)         |
| x402 payment, 1 USDC | Stellar testnet  | [`e47b3352…4872`](https://stellar.expert/explorer/testnet/tx/e47b335289a98f94008c6f3a8ed371a2e68eb2e1ee2ab35c7d238ce8d88a4872) |

Earlier payments of the same run, while the price was 0.01 USDC and then 1 USDC, also went to Unified Wallet 1. Before the Withdrawal it held 3.02 USDC on Base Sepolia, 3.01 on Arbitrum Sepolia, 2.01 on Arc testnet and 2.01 on Stellar.

Then the Owner withdrew everything on the live Withdraw page, with one signature:

| Step                                 | Chain            | Transaction                                                                                                                    |
| ------------------------------------ | ---------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `RayController.withdraw`, fee-bumped | Stellar testnet  | [`d467c5cd…1867`](https://stellar.expert/explorer/testnet/tx/d467c5cd9f0b62a8ebb00cba9a8eab5d2e61c78e7cf19b2500f0792ac4971867) |
| `receiveMessage` and burn, 3.02 USDC | Base Sepolia     | [`0x754baef4…18e3`](https://sepolia.basescan.org/tx/0x754baef4161cc007d090652a1b9f932aa63691c38cadf904a2313f80c7a418e3)        |
| `receiveMessage` and burn, 3.01 USDC | Arbitrum Sepolia | [`0x18c939ab…3698`](https://sepolia.arbiscan.io/tx/0x18c939ab863abc22f9b9db55f371f32aa20849ccbd01b6a81afbcde743233698)         |
| `receiveMessage` and burn, 2.01 USDC | Arc testnet      | [`0x66b5ac82…8262`](https://testnet.arcscan.app/tx/0x66b5ac822fef782ffbdd9658191f181c86ae17847637898a980be72e5a1c8262)         |
| `mint_and_forward` from Base Sepolia | Stellar testnet  | [`a8f424e4…88bc`](https://stellar.expert/explorer/testnet/tx/a8f424e40460ebd9a653906db25b367d63587db79916f93a0fd10ad40b9988bc) |
| `mint_and_forward` from Arbitrum     | Stellar testnet  | [`ff9df881…323e`](https://stellar.expert/explorer/testnet/tx/ff9df881a47489355e32a5418b08829d35f44e1c0bbe5e2368f4de7717bf323e) |
| `mint_and_forward` from Arc testnet  | Stellar testnet  | [`4fae193f…17ca`](https://stellar.expert/explorer/testnet/tx/4fae193f3bf3c10a64715151ab923622339e98baf2451b07297867975aa017ca) |

- The Withdrawal is `d467c5cd9f0b62a8ebb00cba9a8eab5d2e61c78e7cf19b2500f0792ac4971867`. The quote held 3 EVM Legs, `{ base-sepolia, 3020000, maxFee 472 }`, `{ arbitrum-sepolia, 3010000, maxFee 471 }` and `{ arc-testnet, 2010000, maxFee 0 }`, and one Stellar Leg of 20,100,000.
- The Relayer in the app's Worker fee-bumped the Owner's transaction (ledger 6,398,384) from `GDSZTNUL7OB56SKPZJEDVBZ4RTLF7OPMDS5CBNN4S4JVKD574QAIF2UO`, delivered each Circle message, and called `mint_and_forward` 3 times (ledgers 6,398,389, 6,398,390 and 6,398,392). The Owner's XLM was 9,998.99997 before and after: it paid no fee.
- The Owner received 2.01, 3.019608, 3.009609 and 2.01 USDC, 10.049217 USDC in total, 44 seconds after the Withdrawal was sent. Circle's fees were 392 and 391 subunits on Base Sepolia and Arbitrum Sepolia, and 0 on Arc testnet. After the run, the 3 EVM Receiving addresses hold 0.

The Withdraw page shows this Withdrawal as **Partly done**, with the Arbitrum Sepolia Leg not arrived. That is wrong: the mint for that Leg succeeded on chain (`ff9df881…323e`), but the Relayer did not save it. Each later run called `mint_and_forward` again and was refused with `NonceAlreadyUsed` (`Error(Contract, #6908)`), until the Durable Object stopped. [Issue #67](https://github.com/ray-protocol/ray/issues/67) records the fix.

Two failures came before the payments above. Both were fixed during the run:

- The Facilitator refused Base Sepolia payments with `invalid_exact_evm_transaction_failed`, because `sepolia.base.org` answered `429` to `eth_sendRawTransaction`. Nothing was sent. Publicnode fixed it ([#66](https://github.com/ray-protocol/ray/pull/66)).
- Payments of 0.01 USDC could not be withdrawn, because each Leg must move at least 1 USDC. The price went up to 1 USDC.

## Dec 22, 2026: one approval withdraws from Stellar and Base Sepolia

The Relayer carried a Withdrawal with a Stellar Leg and a Base Sepolia Leg on Dec 22, 2026 at 11:27 UTC, for [issue #40](https://github.com/ray-protocol/ray/issues/40). It ran from branch `feat/withdraw-stellar-evm` (commit `3cbb6db`), with the Relayer Worker in `vp run dev` on `localhost:8788` and a script that did what the Withdraw screen does: `POST /quotes` through `@rayprotocol/relayer-client`, `checkQuote`, the Owner's one signature, `POST /withdrawals`, then `GET /withdrawals/:id` until the Withdrawal ended. It took 30 seconds.

| Step                                 | Chain           | Transaction                                                                                                                    |
| ------------------------------------ | --------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| USDC `transfer`, 2 USDC              | Base Sepolia    | [`0xc05540c4…fb50`](https://sepolia.basescan.org/tx/0xc05540c4d06d712443955b1a5e1ece17788e4e433e13d411b80d700d5269fb50)        |
| USDC `transfer`, 2 USDC              | Stellar testnet | [`26f0c4ba…7a84`](https://stellar.expert/explorer/testnet/tx/26f0c4badca63d4e95023fb46b616e39cac6d68929b61d323a27898aed907a84) |
| `RayController.withdraw`, fee-bumped | Stellar testnet | [`573ff50b…16a9`](https://stellar.expert/explorer/testnet/tx/573ff50bbb284714489851dfb2ae9024008a3cd88807d9467c6d3086539d16a9) |
| `receiveMessage` and burn, 2 USDC    | Base Sepolia    | [`0x3d12ed59…bc03`](https://sepolia.basescan.org/tx/0x3d12ed59b19bf6d3daacb60563b25c0a28eef0a9bfb76fa60c99683e85f8bc03)        |
| `mint_and_forward` from Base Sepolia | Stellar testnet | [`dac4eaa0…5ec7`](https://stellar.expert/explorer/testnet/tx/dac4eaa0a324571e16a3965d656eefae09fe2f5ecfe124cb3855f446e83d5ec7) |

- The Owner is `GCKMTHJQTXYBOFF36LW7QZCFFQFSQLSWQZA4B4IE2CVDICNJYV2KTUDT`. It is also the recipient.
- The Unified Wallet is number 0, `ray_3wmqxv5u7vu44uucfyvls43uda3i24xs`. Its EVM Receiving address is `0xb30DEC240E82aE0A9764cDf7B09F4503CeF1a683` and its Stellar Receiving address is [`CCUGMDWP72NNV4YQFLVBBJ66EFWJCTILGD2R3GHK6QL3D6MEFHQCID6W`](https://stellar.expert/explorer/testnet/contract/CCUGMDWP72NNV4YQFLVBBJ66EFWJCTILGD2R3GHK6QL3D6MEFHQCID6W). A test Buyer paid 2 USDC to the first and the Owner paid 2 USDC to the second before the run.
- The quote held one EVM Leg, `{ chain: "base-sepolia", amount: "2000000", maxFee: "312" }`, and one Stellar Leg, `{ amount: "20000000", balance: "20000000" }`. `checkQuote` accepted the transaction, one `RayController.withdraw(owner, 0, recipient, 20000000, [{ domain: 6, amount: 2000000, max_fee: 312 }])`.
- The Relayer's fee account `GDSZTNUL7OB56SKPZJEDVBZ4RTLF7OPMDS5CBNN4S4JVKD574QAIF2UO` fee-bumped the Owner's transaction (ledger 6,383,040) and paid 11,826 stroops. The Owner signed once and paid no fee.

In that one transaction, the Stellar Receiving address sent 20,000,000 to the recipient, `RayController` emitted `stellar_leg_sent` with topics `[stellar_leg_sent, owner, 0]`, and `RayController` called `RayRouter.withdraw`, which emitted `leg_sent` for domain 6 and sent one Circle message. The Relayer ended the Stellar Leg Arrived from the event, delivered the message on Base Sepolia, and called `mint_and_forward` on Stellar (ledger 6,383,044). The Withdrawal ended Done, with both Legs Arrived. After the run, both Receiving addresses hold 0. The deployed `RayController` and `RayRouter` code is the code in this commit: `stellar contract fetch` gives the Wasm hashes `793e227c…422a` and `6c3d7f97…1d30`, the same as `stellar contract build`.

## Dec 22, 2026: a Withdrawal of a Unified Wallet's Stellar USDC, through the Relayer

The Relayer carried a Withdrawal with one Stellar Leg on Dec 22, 2026 at 11:10 UTC, for [issue #39](https://github.com/ray-protocol/ray/issues/39). It ran from branch `feat/withdraw-stellar` (commit `a0f80fb`), with the Relayer Worker in `vp run dev` on `localhost:8788` and a script that did what the Withdraw screen does: `POST /quotes` through `@rayprotocol/relayer-client`, `checkQuote`, the Owner's signature, `POST /withdrawals`, then `GET /withdrawals/:id` until the Withdrawal ended.

| Step                                 | Ledger    | Transaction                                                                                                                    |
| ------------------------------------ | --------- | ------------------------------------------------------------------------------------------------------------------------------ |
| USDC `transfer`, 2 USDC              | 6,382,830 | [`92dc517b…f690`](https://stellar.expert/explorer/testnet/tx/92dc517b7e39163fa81f4ecec2b60e8f94e0186195058793d1902635abbef690) |
| `RayController.withdraw`, fee-bumped | 6,382,840 | [`84c3b4b9…8e9d`](https://stellar.expert/explorer/testnet/tx/84c3b4b902a9a7766d57de0effebd420e287bd09d1ffce3dd640a60aae6f8e9d) |

- The Owner is `GCKMTHJQTXYBOFF36LW7QZCFFQFSQLSWQZA4B4IE2CVDICNJYV2KTUDT`. It is also the recipient.
- The Unified Wallet is number 1, `ray_h2o73to7qfvyart2msstekhfyq7nsfm5`. Its Stellar Receiving address is [`CB2Q5YGE3MXXWHIFQQIDRXB4NNAWHAQSFPDXDVMMGHN6OQV4VONZ3SM7`](https://stellar.expert/explorer/testnet/contract/CB2Q5YGE3MXXWHIFQQIDRXB4NNAWHAQSFPDXDVMMGHN6OQV4VONZ3SM7). Before the run it had no contract (`stellar contract info interface` answered `Contract not found`) and held 100,001. The Owner paid it 20,000,000 (2 USDC) first.
- The quote held one Stellar Leg, `{ amount: "20000000", balance: "20100001" }`, no EVM Leg and no max fee. `checkQuote` accepted the transaction, one `RayController.withdraw(owner, 1, recipient, 20000000, [])`.
- The Relayer's fee account `GDSZTNUL7OB56SKPZJEDVBZ4RTLF7OPMDS5CBNN4S4JVKD574QAIF2UO` fee-bumped the Owner's transaction and paid 7,779,952 stroops. The Owner paid no fee.

In that one transaction, `RayController` deployed the `RayAccount` at the Stellar Receiving address, and the `RayAccount` sent 20,000,000 to the recipient. The transaction emitted one USDC `transfer` event from the Stellar Receiving address to the recipient and one `stellar_leg_sent` event with topics `[stellar_leg_sent, owner, 1]`. The Relayer read that event and ended the Withdrawal Done, with the Stellar Leg Arrived, on its first run. It called no Circle step. After the run, the Stellar Receiving address holds 100,001 and has the `RayAccount` code, with `pay` as its only function.

The test fixture `packages/stellar/tests/fixtures/stellar-leg-transactions.json` also holds a failed Stellar Leg: [`9e426141…2fe9`](https://stellar.expert/explorer/testnet/tx/9e426141696728e16312cc45d14865d67f6deb14e8dd398f4f7a946ad6252fe9) (ledger 6,382,702), sent by the Owner without the Relayer, asked for 20,000,000 from Unified Wallet 0, which held 0. It emitted `stellar_leg_failed` with reason `AboveBalance`, and nothing moved.

## Dec 22, 2026: the first payment to a new Stellar Receiving address, through Ray's Stellar settlement

`createStellarSettlement` from `@rayprotocol/stellar` settled a stock x402 Stellar payment on Dec 22, 2026 at 10:28 UTC, for [issue #37](https://github.com/ray-protocol/ray/issues/37). It ran from branch `feat/facilitator-stellar`, in Node, with core's `settlementOf` and no Worker. The Buyer was `@x402/stellar` 2.34.0's client, unmodified.

| Step                                  | Ledger    | Transaction                                                                                                                    |
| ------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------ |
| x402 payment, 0.0001 USDC, first ever | 6,382,333 | [`c455e082…5ccd`](https://stellar.expert/explorer/testnet/tx/c455e082f4c6553af29e526062181f0b8995c688d4dd13db91da78f735ea5ccd) |

- The `payTo` is number 2 of the Owner `GCKMTHJQTXYBOFF36LW7QZCFFQFSQLSWQZA4B4IE2CVDICNJYV2KTUDT`, [`CCKAA6AQVMCNZ54LM7PHQDIFZQSKVQBJWHN2UXIDQCCSJ23ZNNGHT3YR`](https://stellar.expert/explorer/testnet/contract/CCKAA6AQVMCNZ54LM7PHQDIFZQSKVQBJWHN2UXIDQCCSJ23ZNNGHT3YR). USDC `balance` read 0 before the payment: it had no USDC balance entry and no contract.
- The Buyer is `GDA3MFDMJZY4PNT7N7OPQJUIY64VQNOS36YFRIT2NDWPPONWXVJVHSCH`. It paid no XLM.
- The fee account is a new friendbot account, `GDLV5YOM57FGDGXXKTI56F2IO5CWBQ5633BO4WGLYVOJD4BSD2RHQ4XA`. It sent the transaction and paid its fee.
- The simulated fee was 41,785,625 stroops and 36,332,439 were charged. With a limit of 30,000,000 stroops the same payment was refused with `invalid_exact_stellar_payload_fee_exceeds_maximum` and nothing was sent. Ray's limit is now 100,000,000 stroops.
- Stellar RPC's `getTransaction` gave ledger 6,382,333 and a close time of 1,797,935,322 s, the values a `payments` row holds.

## Dec 22, 2026: a Stellar payment through x402.org's facilitator

A stock x402 Stellar client paid the example API through x402.org's facilitator on Dec 22, 2026 at 10:10 UTC, for [issue #36](https://github.com/ray-protocol/ray/issues/36). The paid API ran `accepts()` from commit `f7fb4fa` with `FACILITATOR=x402.org`. The Buyer was `examples/buyer` with `@x402/stellar` 2.34.0, unmodified. The full record is in [`stellar-x402-org.json`](../examples/buyer/results/stellar-x402-org.json).

| Step                                      | Ledger    | Transaction                                                                                                                    |
| ----------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------ |
| USDC `transfer`, 0.0000001 USDC           | 6,382,110 | [`45c3d7b6…2077`](https://stellar.expert/explorer/testnet/tx/45c3d7b6d4ff0416bee8b632dc280d365ac84301df5d13e70d17813fa89f2077) |
| x402 payment, 0.01 USDC, through x402.org | 6,382,114 | [`56cdb9b3…79c6`](https://stellar.expert/explorer/testnet/tx/56cdb9b3bd355fe46d1fc5dde6410f4a0ab7d6286f16d343abcce0906c3679c6) |

- The Unified Wallet is number 1 of the Owner `GCKMTHJQTXYBOFF36LW7QZCFFQFSQLSWQZA4B4IE2CVDICNJYV2KTUDT`, `ray_h2o73to7qfvyart2msstekhfyq7nsfm5`. Its Stellar Receiving address is [`CB2Q5YGE3MXXWHIFQQIDRXB4NNAWHAQSFPDXDVMMGHN6OQV4VONZ3SM7`](https://stellar.expert/explorer/testnet/contract/CB2Q5YGE3MXXWHIFQQIDRXB4NNAWHAQSFPDXDVMMGHN6OQV4VONZ3SM7), the `payTo` that `accepts()` offered for `stellar:testnet`. It has no contract.
- The Buyer is `GDA3MFDMJZY4PNT7N7OPQJUIY64VQNOS36YFRIT2NDWPPONWXVJVHSCH`, a new friendbot account with a USDC trustline and USDC from the testnet DEX.
- x402.org's facilitator sent the payment from `GC6CSXBV…YN3K` and paid its fee of 16,230 stroops from `GC5OLUZ4…NRET` with a fee bump. The Buyer paid no XLM.

The first try was refused. With no USDC at the Stellar Receiving address yet, the paid request answered 402 with `invalid_exact_stellar_payload_fee_exceeds_maximum`, and nothing was sent to the chain. The first USDC transfer to an address creates its USDC balance entry. A simulated transfer of 0.01 USDC from the Buyer needed a resource fee of 25,702,902 stroops to the empty address, and 11,328 stroops to an address that already holds USDC. The facilitator's limit is 50,000 stroops (`maxTransactionFeeStroops` in `@x402/stellar`). So the Owner sent 1 unit (0.0000001 USDC) to the address first, which cost 22,347,115 stroops. Then the Buyer paid again, and x402.org's facilitator settled it.

`balance` on the USDC contract read 1 for the Stellar Receiving address before the payment, and 100,001 after it. The 100,000 is the price of $0.01 at 7 decimals.

## Dec 22, 2026

`RayController` was deployed on Stellar testnet on Dec 22, 2026 at 10:00 UTC, from commit `30c22d6`, for [issue #35](https://github.com/ray-protocol/ray/issues/35). Then one `RayController.withdraw` call deployed a Unified Wallet's `RayAccount` and paid its Stellar Leg to the recipient. Every hash below was read back from Stellar testnet after the run.

| Step                                  | Ledger    | Transaction                                                                                                                    |
| ------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Upload `RayAccount` Wasm              | 6,381,997 | [`cafd428b…0e20`](https://stellar.expert/explorer/testnet/tx/cafd428b05ff77138513c089a528c3ceeb2012c1c87f0cef38ef22b8d08f0e20) |
| Upload `RayController` Wasm           | 6,381,999 | [`76dd9071…f1bb`](https://stellar.expert/explorer/testnet/tx/76dd907119407405479b6cc3f08f09a1bafd2449fad8506f3a7330e3f4a9f1bb) |
| Deploy `RayController`, salt 2        | 6,382,000 | [`2a2d55e9…ef09`](https://stellar.expert/explorer/testnet/tx/2a2d55e919129b596fb5662a431d316119e7eb4d824c960f86cc6581ee91ef09) |
| USDC `transfer`, 2 USDC               | 6,382,005 | [`38cedbf2…2f48`](https://stellar.expert/explorer/testnet/tx/38cedbf20bb2cf93cf09437680c8448a80ab2322199b2c7107edced17c382f48) |
| `RayController.withdraw`, Stellar Leg | 6,382,008 | [`9fe13255…851d`](https://stellar.expert/explorer/testnet/tx/9fe1325541fdaed13c5bc1a4e2710d6b3975d60d2dc4dc88503fca4bce0c851d) |

- `RayController` is [`CDFFX6EMWSO2IS3HJIGRYRGW4GFJBLOUXQW76PRY44NXWL4DJ2TJTNM5`](https://stellar.expert/explorer/testnet/contract/CDFFX6EMWSO2IS3HJIGRYRGW4GFJBLOUXQW76PRY44NXWL4DJ2TJTNM5): RayRouter's deployer `GBHIIKBW…DSGF` with salt 2 ([ADR 0017](adr/0017-stellar-receiving-address-is-a-rayaccount-from-raycontroller.md)). Its Wasm hash is `793e227c…422a` (4,327 bytes). The `RayAccount` Wasm hash is `e7ee56b5…f118` (977 bytes), the same as `contracts/stellar/ray-account/ray_account.wasm`.
- The Owner is `GCKMTHJQTXYBOFF36LW7QZCFFQFSQLSWQZA4B4IE2CVDICNJYV2KTUDT`. It is also the recipient, and it has a USDC trustline.
- The Unified Wallet is number 0, `ray_3wmqxv5u7vu44uucfyvls43uda3i24xs`. Its Stellar Receiving address is [`CCUGMDWP72NNV4YQFLVBBJ66EFWJCTILGD2R3GHK6QL3D6MEFHQCID6W`](https://stellar.expert/explorer/testnet/contract/CCUGMDWP72NNV4YQFLVBBJ66EFWJCTILGD2R3GHK6QL3D6MEFHQCID6W), from `receivingAddress(walletId, "stellar")` in `@rayprotocol/core/wallets`.

The Owner paid 2 USDC (20,000,000) to the Stellar Receiving address while it had no contract. Then the Owner signed `withdraw(owner, 0, recipient, 20000000, [])`. In that one transaction, `RayController` deployed the `RayAccount` at the Stellar Receiving address, and the `RayAccount` sent 20,000,000 to the recipient. The transaction emitted one USDC `transfer` event from the Stellar Receiving address to the recipient and one `stellar_leg_sent` event. After the run, the Stellar Receiving address holds 0 and has the `RayAccount` code, with `pay` as its only function. The Owner sent this transaction itself, with no Relayer.

## Dec 19, 2026

`vp run demo` ran on Dec 19, 2026 at 17:14 UTC, on commit `5a9275f` with the demo changes added. The Withdrawal is Done, and each Leg arrived on Stellar. The full record is in [`run.json`](recorded-runs/demo/run.json). The demo script that ran it was deleted later ([ADR 0019](adr/0019-the-relayer-is-part-of-the-app.md)).

| Step                 | Chain            | Transaction                                                                                                                    |
| -------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| x402 payment         | Base Sepolia     | [`0x05dfd1c1…908c`](https://sepolia.basescan.org/tx/0x05dfd1c107889d8981b2b3122da1d936f28499f8a76ee933401c85ae3968908c)        |
| x402 payment         | Arbitrum Sepolia | [`0xc18c4f41…aed7`](https://sepolia.arbiscan.io/tx/0xc18c4f41bdf3d4ab36c6fb9c25e4fd44401f89fd4a3268701c745c3f7d46aed7)         |
| x402 payment         | Arc testnet      | [`0x3537bc26…ca49`](https://testnet.arcscan.app/tx/0x3537bc26ee30af204b6fa6abadf5558f6258b2aeefbd46cd5de51448e91fca49)         |
| `RayRouter.withdraw` | Stellar testnet  | [`bca8935c…52d1`](https://stellar.expert/explorer/testnet/tx/bca8935c3bba1d1b560263533847ee72b17827cff89bcd04d7ae8249e0b952d1) |
| Burn, 2 USDC         | Base Sepolia     | [`0x4af3dbd2…47be`](https://sepolia.basescan.org/tx/0x4af3dbd24628b66917a21c0626281f7a4ea9c757cd9e355ac8d854bd473d47be)        |
| Mint on Stellar      | Stellar testnet  | [`41972525…3f35`](https://stellar.expert/explorer/testnet/tx/41972525b849053c160527eef860ea7d10e06546294c02c01b941eb5e9623f35) |
| Burn, 1 USDC         | Arbitrum Sepolia | [`0x166565fc…623f`](https://sepolia.arbiscan.io/tx/0x166565fc02e08d6370966ba7966fb3778d32d37f93f4b8c4cd9800481485623f)         |
| Mint on Stellar      | Stellar testnet  | [`38d56918…d612`](https://stellar.expert/explorer/testnet/tx/38d5691805320e3fffa459314bd16752e6bc47fec95eaedb845566f01bc7d612) |
| Burn, 1 USDC         | Arc testnet      | [`0x30ca11d1…9443`](https://testnet.arcscan.app/tx/0x30ca11d10dcce75ecc948de16a0d933db55aae77fa5159d8c3f84e3a31c89443)         |
| Mint on Stellar      | Stellar testnet  | [`1aa8a72a…559a`](https://stellar.expert/explorer/testnet/tx/1aa8a72abd6ef9a59fbd43f788460d40a1951a5ef9baa93c0303255f03b9559a) |

- The Owner is [`GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP`](https://stellar.expert/explorer/testnet/account/GAR6BU7ETK6J4UFBLF4J5MSTW5RN7DUYADYKAEPZ3VAMFLWC4EI4A3PP). It is also the recipient.
- The Unified Wallet is number 0, `ray_rdh2aj4khsfpktd6epzdntgfszuklo5a`.
- Its Receiving address is `0xe807138d58d3fdD0fF9Fab6bcf0751bB291878FB` on each chain.

The Relayer fee-bumped `RayRouter.withdraw`, so the Owner paid no fee. On each chain, one `receiveMessage` transaction received the message and burned the Leg through CCTP. One `mint_and_forward` transaction on Stellar then paid each Leg to the Owner.

The Base Sepolia Leg moved 2 USDC, not 1. An earlier try paid 1 USDC on Base Sepolia ([`0x24cec1fd…61a1`](https://sepolia.basescan.org/tx/0x24cec1fd3f9f59304b21c514b6d2a528883477884cb736a334e023f6f91361a1)) and then stopped, because the Buyer could not write its results file. That USDC stayed in the Unified Wallet, and this run withdrew it.

## Earlier runs

- [`docs/research/build-facts.md`](research/build-facts.md) records the day-1 checks, the test that proved Circle carries Ray's messages, and the deploys.
- [`examples/buyer/results/payments.json`](../examples/buyer/results/payments.json) records a payment on each chain to a Receiving address with no code (day-1 check 4).
- [`recorded-runs/withdraw`](recorded-runs/withdraw) records Withdrawals from `vp run withdraw`, the Relayer's command line before it was deleted:
  - `base-sepolia.json`: one Leg from Base Sepolia.
  - `three-chains.json`: one Leg from each chain, Done.
  - `partly-done.json`: one Leg asked for more than the balance. That Leg failed and its money stayed in the Unified Wallet.
