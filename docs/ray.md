# Ray

Ray helps API sellers on Stellar get paid by x402 buyers on EVM chains, and then bring that USDC home to Stellar.

A Seller connects its Stellar wallet and creates a Unified Wallet. The Unified Wallet has a Wallet ID and one Receiving address, which is the same on every EVM chain. Buyers keep their stock x402 clients and pay on whichever chain they hold USDC on. When the Seller is ready, it withdraws to Stellar by approving one Stellar transaction in its wallet. The money moves through Circle CCTP, and Ray pays the gas.

Ray never holds funds. Only the Owner's Stellar wallet can move them, and the only way out is CCTP to Stellar.

Design date: Dec 15, 2026. Updated Dec 16, 2026. Terms are defined in [GLOSSARY.md](../GLOSSARY.md), decisions are recorded in [docs/adr](adr), and checked facts are in [build-facts.md](research/build-facts.md).

## The problem

Most x402 buyers pay with USDC on Base, where about 45% of x402 transactions settle; about 34% settle on Solana. Stellar sees about 3 to 14 x402 payments a day ([market-and-prior-art.md](research/market-and-prior-art.md)). To reach those buyers today, a Stellar seller needs an EVM wallet and a facilitator on each chain. It then has to collect the funds and bridge them to Stellar by hand.

## How it works

1. **Sign in.** The Seller connects a Stellar wallet (Varial, xBull, LOBSTR, Hana, Albedo, Rabet, or a Ledger through Varial) with Stellar Wallets Kit. It proves that it controls the wallet with SEP-10. That wallet is the **Owner**.
2. **Create a Unified Wallet.** The website gives the Unified Wallet the Owner's next number (0, 1 or 2). The Wallet ID and the Receiving address are computed from the Owner and that number, with no network call. Nothing is deployed yet.
3. **Get an API key.** The Owner issues an API key for Ray's Facilitator. The key belongs to the Owner and works for all of its Unified Wallets. A Seller that uses another facilitator, such as CDP's, doesn't need one.
4. **Accept payments.** The Seller adds a few lines to its stock x402 server:

   ```ts
   import { accepts } from "@rayprotocol/x402";
   import { HTTPFacilitatorClient } from "@x402/core/server";
   import { ExactEvmScheme } from "@x402/evm/exact/server";
   import { paymentMiddleware, x402ResourceServer } from "@x402/hono";
   import { ExactStellarScheme } from "@x402/stellar/exact/server";

   const headers = { Authorization: `Bearer ${process.env.RAY_API_KEY}` };
   const facilitator = new HTTPFacilitatorClient({
     url: "https://testnet-facilitator.useray.xyz",
     createAuthHeaders: async () => ({ verify: headers, settle: headers, supported: headers }),
   });

   const routes = {
     "GET /weather": {
       accepts: await accepts({
         walletId: "ray_5kq3…",
         price: "$0.01",
         env: "testnet",
         facilitator,
       }),
     },
   };

   const server = new x402ResourceServer(facilitator)
     .register("eip155:*", new ExactEvmScheme())
     .register("stellar:*", new ExactStellarScheme());
   app.use(paymentMiddleware(routes, server));
   ```

   The Facilitator client is the stock `HTTPFacilitatorClient`, with the API key as a Bearer header. Always set `url`. Without it, the client sends the key to `https://x402.org/facilitator` ([ADR 0020](adr/0020-each-environment-has-its-own-hosts-workers-and-database.md)).

   `accepts()` returns one USDC payment option per chain that both Ray and the Seller's facilitators support. The EVM options all pay the same Receiving address, and the `stellar:testnet` option pays the Unified Wallet's Stellar Receiving address. Both come from the Wallet ID alone. If the Seller passes CDP's facilitator and CDP only supports Base, the Seller is paid only on Base. To be paid on every chain, the Seller uses Ray's Facilitator.

   The server must register a scheme for each network that `accepts()` returns. `x402ResourceServer` refuses to start with an option on a network that has no scheme, so a server that registers only `eip155:*` fails when a facilitator supports `stellar:testnet`. Install `@x402/stellar` and register `stellar:*`, as above.

5. **Get paid.** A Buyer's x402 client picks its chain and signs an EIP-3009 payment. The facilitator settles it, and USDC lands at the Receiving address, even before anything is deployed there. On Stellar, the first payment to a Stellar Receiving address also creates its USDC balance entry. That payment costs more in fees than x402.org's and CDP's facilitators allow, so they refuse it. Send any USDC amount to the address once from a funded account first ([examples/README.md](../examples/README.md)).
6. **Withdraw to Stellar.** The Seller picks an amount for each chain and a Stellar recipient (by default the Owner). It then approves one Stellar transaction in its wallet. Ray's Stellar contract sends one Circle message per chain. On each chain, `RayFactory` receives the message and burns the USDC through CCTP to Stellar. Ray's Relayer carries each step and pays the gas.

## Wallet ID and the Receiving address

```text
owner     = the Owner's 32-byte ed25519 public key (its G… address)
walletId  = bytes16(keccak256("ray.wallet.v1" ‖ owner ‖ uint32 index))
checksum  = first 4 bytes of keccak256(walletId)
Wallet ID = "ray_" + lowercase base32 (RFC 4648, no padding) of walletId ‖ checksum
          = 36 characters, for example ray_rdh2aj4khsfpktd6epzdntgfszuklo5a
address   = CREATE2(RayFactory, salt = bytes32(walletId), init code = ERC-1167 clone of RayAccount)
```

- `RayFactory` is deployed through the CREATE2 deployer `0x4e59b448…4956C` with salt 0, so its address is the same on every chain. Its constructor deploys the one `RayAccount` that every Receiving address clones, so the SDK needs only the factory's address and the Wallet ID to compute a Receiving address offline ([ADR 0005](adr/0005-rayfactory-address-is-pinned-by-its-bytecode.md)). The Wallet ID format is [ADR 0004](adr/0004-wallet-id-is-lowercase-base32-with-a-keccak-checksum.md).
- [`test-vectors.json`](../test-vectors.json) holds worked cases. The SDK and `RayFactory.predict` check every Wallet ID and Receiving address in it, and the Rust code checks every Owner key.
- The Receiving address stores nothing. It obeys only `RayFactory`, and the factory finds it from the `owner` and `index` in a message that Circle has attested. A Receiving address can therefore only be moved by its own Owner.
- Anyone can deploy a Receiving address; the result is the same. The factory deploys it the first time a Withdrawal reaches that chain, in the same transaction.
- Every Receiving address can be rebuilt from the Owner's address and a number, so there is no backup file ([ADR 0003](adr/0003-receiving-address-from-owner-and-counter.md)).

## Components

| Component              | Runs on         | What it does                                                                                                                                                                                                         |
| ---------------------- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Website                | Web             | Wallet sign-in (SEP-10), Unified Wallets, API keys, balances and payments per chain, Withdrawals                                                                                                                     |
| `@rayprotocol/x402`    | Seller's server | `accepts({ walletId, price, env, facilitator })`, with a stock `HTTPFacilitatorClient` as `facilitator`                                                                                                              |
| Facilitator            | Ray infra       | Stock `@x402/core` facilitator with the EVM and Stellar exact schemes, for USDC on every Ray chain. Needs an API key, and settles only to Receiving addresses of that key's Owner. Pays the gas and the Stellar fees |
| `RayRouter`            | Stellar         | Ray's Soroban contract. Checks the Owner's approval and the recipient, then sends one Circle message per Leg. No admin, no upgrade                                                                                   |
| `RayController`        | Stellar         | Deploys each Stellar Receiving address, a `RayAccount`, and pays the Stellar Leg from it. Calls `RayRouter.withdraw` for the EVM Legs under the same Owner approval. No admin, no upgrade                            |
| `RayAccount` (Stellar) | Stellar         | The code behind every Stellar Receiving address. Holds USDC and pays it out only when `RayController` says so. No admin, no upgrade, no storage                                                                      |
| `RayFactory`           | Each EVM chain  | Receives Circle messages from `RayRouter`, deploys Receiving addresses, and tells them to burn. No admin                                                                                                             |
| `RayAccount`           | Each EVM chain  | The code behind every Receiving address, each a minimal clone of it. Holds USDC and only burns it to Stellar through CCTP when `RayFactory` says so. No admin                                                        |
| Relayer                | Ray infra       | Quotes, fee-bumps and sends the Owner's transaction, polls Circle Iris, delivers each message, calls `mint_and_forward`, pays gas. Can't move funds on its own                                                       |
| Circle CCTP V2 + Iris  | Circle          | Carries messages from Stellar, burns USDC on EVM, attests, and mints on Stellar through `CctpForwarder`                                                                                                              |

The website and the Facilitator are apps that compose `@rayprotocol/core`, and they never call each other ([ADR 0012](adr/0012-apps-compose-core-and-adapters.md)). The website and the Facilitator share one D1 database for Owners' API keys and Unified Wallets ([ADR 0014](adr/0014-owners-live-in-one-d1-database.md)). A Withdrawal's steps are core's withdrawal service. The Relayer runs them inside the website's Worker, and the Withdraw page reaches it only through server functions behind the session ([ADR 0019](adr/0019-the-relayer-is-part-of-the-app.md)).

## Architecture

```mermaid
flowchart LR
  subgraph Seller["Seller"]
    W["Stellar wallet (Owner)"]
    WEB["Ray website"]
    API["Paid API + @rayprotocol/x402"]
  end

  subgraph Buyers["Buyers"]
    B1["Buyer on Base"]
    B2["Buyer on Arbitrum / Arc"]
  end

  FAC["Facilitator (Ray's or another)"]
  REL["Ray Relayer"]
  IRIS["Circle Iris"]

  subgraph Stellar["Stellar"]
    RR["RayRouter"]
    MTS["MessageTransmitterV2"]
    CF["CctpForwarder"]
    DEST["Recipient"]
  end

  subgraph EVM["Each EVM chain"]
    USDC["USDC"]
    MTE["MessageTransmitterV2"]
    RF["RayFactory"]
    RA["RayAccount<br/>same address on every chain"]
    TM["TokenMessengerV2"]
  end

  W -- "sign in, approve Withdrawal" --> WEB
  B1 -- "x402" --> API
  B2 -- "x402" --> API
  API -- "verify / settle" --> FAC
  FAC -- "transferWithAuthorization" --> USDC
  USDC -. "balance" .-> RA
  WEB -- "signed transaction" --> REL
  REL -- "fee-bump, submit" --> RR
  RR -- "send_message per Leg" --> MTS
  MTS -. "message" .-> IRIS
  REL -- "receiveMessage" --> MTE
  MTE --> RF
  RF -- "deploy if needed, burn" --> RA
  RA -- "depositForBurnWithHook (domain 27)" --> TM
  TM -. "burn" .-> IRIS
  REL -- "mint_and_forward" --> CF
  CF -- "USDC" --> DEST
```

## Sign in and create a Unified Wallet

```mermaid
sequenceDiagram
  autonumber
  actor S as Seller
  participant W as Stellar wallet
  participant D as Website
  participant B as Ray backend

  S->>D: Connect wallet
  D->>B: ask for SEP-10 challenge
  B-->>D: challenge transaction
  D->>W: sign challenge
  W-->>D: signed challenge
  D->>B: signed challenge
  B-->>D: session for G… (the Owner)
  S->>D: Create Unified Wallet
  D->>B: create Unified Wallet
  B-->>D: next number, Wallet ID, Receiving address (from the SDK, offline)
  S->>D: Create API key
  B-->>D: API key (shown once)
  D-->>S: Wallet ID ray_5kq3…, Receiving address, API key, code snippet
```

## A Buyer pays

```mermaid
sequenceDiagram
  autonumber
  actor A as Buyer on Base
  participant API as Seller API
  participant F as Facilitator
  participant U as USDC on Base
  participant RA as Receiving address

  A->>API: GET /weather
  API-->>A: 402, one option per supported chain, all payTo = Receiving address
  A->>A: pick Base, sign EIP-3009 payment
  A->>API: retry with payment
  API->>F: verify, settle
  F->>U: transferWithAuthorization(Buyer to Receiving address)
  U-->>RA: balance increases (no deploy needed)
  F-->>API: settle tx
  API-->>A: 200 OK
```

## The Owner withdraws to Stellar

```mermaid
sequenceDiagram
  autonumber
  actor S as Seller
  participant W as Stellar wallet
  participant D as Website
  participant R as Relayer
  participant RR as RayRouter (Stellar)
  participant IR as Circle Iris
  participant RF as RayFactory (each chain)
  participant RA as Receiving address
  participant CF as CctpForwarder (Stellar)

  S->>D: Withdraw to Stellar
  D->>R: quote
  R->>IR: Fast Transfer fee per chain
  R-->>D: Legs with amount and max fee, unsigned transaction (5 min limit)
  D->>S: show recipient, amounts, fees
  S->>W: approve transaction
  W-->>D: signed transaction
  D->>R: signed transaction
  R->>RR: fee-bump and submit withdraw(owner, index, recipient, legs)
  RR->>RR: Owner auth, recipient check, Leg checks
  RR->>IR: one Circle message per Leg (via MessageTransmitterV2)

  par each chain
    R->>IR: poll until attested
    R->>RF: receiveMessage(message, attestation)
    RF->>RF: from RayRouter on domain 27?
    RF->>RA: deploy if needed, burn(amount, maxFee, recipient)
    RA->>RA: amount ≥ $1 and ≤ balance? else Leg fails, nothing moves
    RA->>RA: depositForBurnWithHook to Stellar, recipient in hook data
  end

  R->>IR: poll each burn until attested
  R->>CF: mint_and_forward(message, attestation)
  CF-->>S: USDC at the recipient
  R-->>D: states and tx hashes
```

If Ray is down, the Owner can still finish a Withdrawal without Ray. It calls `RayRouter` from any Stellar wallet, delivers each Circle message from any EVM wallet, and calls `mint_and_forward` from any Stellar wallet. Every step is open to anyone.

## What the Seller sees

A Withdrawal exists once the Owner approves it. Before that, it is only a quote on screen, and it lapses after 5 minutes.

| Withdrawal      | Meaning                                       |
| --------------- | --------------------------------------------- |
| **In progress** | Some money is still on its way                |
| **Done**        | All the money arrived                         |
| **Partly done** | Some chains sent their money, and some failed |
| **Failed**      | No money moved                                |

| Each chain (Leg) | Meaning                                                                                                                                   |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| **Sending**      | The money is on its way to Stellar                                                                                                        |
| **Arrived**      | The money is at the recipient                                                                                                             |
| **Failed**       | Nothing moved from this chain, for example because the balance was too low. The money stays in the Unified Wallet for the next Withdrawal |

## Contracts

### `RayRouter` (Stellar, Soroban)

```rust
pub struct Leg {
    pub domain: u32,   // CCTP domain: Arbitrum 3, Base 6, Arc 26
    pub amount: i128,  // USDC, 6 decimals, exact
    pub max_fee: i128, // CCTP Fast Transfer fee cap
}

fn withdraw(env: Env, owner: Address, index: u32, recipient: String, legs: Vec<Leg>);
```

`withdraw` can be called by anyone and checks five things:

1. `owner.require_auth()`. The Owner signed this transaction in its wallet.
2. `owner` is a G… account.
3. `recipient` parses as a G…, C… or M… address with a correct checksum, and isn't the USDC contract or the CctpForwarder.
4. Every Leg names a different Ray chain, has `amount` of at least 1 USDC, and has `max_fee` from 0 to below `amount`.
5. There are at most 3 Legs.

For each Leg it calls Circle's `MessageTransmitterV2.send_message` with:

- `destination_domain = leg.domain`
- `recipient = RayFactory`
- `destination_caller = 0`, so anyone can deliver
- the body `version ‖ owner ‖ index ‖ amount ‖ max_fee ‖ recipient`

Then it emits a `leg_sent` event. It has no admin, no upgrade function and no storage. Circle's addresses and `RayFactory`'s are constants, and its contract ID is fixed by its deployer and salt before `RayFactory` is built ([ADR 0008](adr/0008-rayrouter-id-is-fixed-before-rayfactory-is-built.md)).

### `RayFactory` and `RayAccount` (each EVM chain)

```solidity
interface IRayFactory is IMessageHandlerV2 {
    function predict(bytes32 owner, uint32 index) external view returns (address);
    function deploy(bytes32 owner, uint32 index) external returns (address);
}

interface IRayAccount {
    event LegBurned(uint256 amount, uint256 maxFee, bytes recipient);
    event LegFailed(uint256 amount, uint256 balance);
    function burn(uint256 amount, uint256 maxFee, bytes calldata recipient) external;
}
```

The factory's message handlers run these steps:

1. Check that `msg.sender` is Circle's MessageTransmitterV2, `sourceDomain == 27`, and `sender` is `RayRouter`.
2. Decode the body, then find the Receiving address from `owner` and `index`, deploying it if it has no code.
3. Call `burn`, then return true, so Circle closes the message even when the Leg failed. A failed Leg can never run later ([ADR 0001](adr/0001-owner-approves-withdrawals-with-a-cctp-message.md)).

`burn` takes calls only from `RayFactory`. If `amount` is under 1 USDC or over the balance, it emits `LegFailed` and moves nothing. Otherwise it emits `LegBurned` and burns. Both events come from the Receiving address itself. They are emitted before the call to Circle, which `forge lint` requires.

`burn` calls `depositForBurnWithHook` with:

- domain 27
- `minFinalityThreshold = 1000` (Fast Transfer)
- `mintRecipient` and `destinationCaller` both set to Stellar's `CctpForwarder`
- hook data of 24 zero bytes, version 0, the recipient's length, then the recipient strkey

The USDC address per chain, domain 27, the CctpForwarder, TokenMessengerV2, MessageTransmitterV2 and `RayRouter` are constants in the bytecode, and no admin can change them ([ADR 0002](adr/0002-cctp-values-are-constants-in-the-bytecode.md)).

## Security

| Risk                                        | How Ray handles it                                                                                                                                                                                |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ray or its Relayer tries to take funds      | A Receiving address only burns to Stellar, only on an order from `RayFactory`, and only for a message from `RayRouter` that Circle attested. The Relayer can carry messages but can't change them |
| Someone changes the recipient or amounts    | They are inside the Owner's signed Stellar transaction and the Circle message                                                                                                                     |
| Someone else's Owner moves a Unified Wallet | The Receiving address is found from the `owner` in the message, and `RayRouter` only puts an `owner` there after `owner.require_auth()`                                                           |
| Replay                                      | Each Leg is one Circle message, and Circle uses up its nonce on delivery. A Leg that can't run is marked Failed and also used up                                                                  |
| Wrong Stellar recipient                     | Checked by Soroban's address parser in `RayRouter` before any message is sent. The website also checks that a G… recipient has a USDC trustline before the Owner signs                            |
| `RayRouter` is changed                      | It has no admin and no upgrade function. A fix means a new Router, a new factory and new Unified Wallets                                                                                          |
| Circle moves the CctpForwarder              | Current Unified Wallets can't withdraw until a new factory exists ([ADR 0002](adr/0002-cctp-values-are-constants-in-the-bytecode.md))                                                             |
| Ray goes offline                            | Every step is open to anyone, and every Receiving address can be rebuilt from public data                                                                                                         |
| Someone spends Ray's gas                    | Ray's Facilitator needs an API key and settles only to that Owner's Receiving addresses. The Relayer applies the limits below                                                                     |

## Limits

Ray pays all gas and earns nothing during the hackathon, so it caps what it sponsors:

- 1 USDC minimum per Leg, enforced on-chain.
- 10 Withdrawals per Unified Wallet per day, enforced by the Relayer.
- 3 Unified Wallets per Owner, enforced by the Relayer.

Anyone who pays their own gas can go beyond the two Relayer limits.

## Chains

| Environment           | Paid on                                     | Withdrawn to    |
| --------------------- | ------------------------------------------- | --------------- |
| Testnet               | Base Sepolia, Arbitrum Sepolia, Arc testnet | Stellar testnet |
| Mainnet (after audit) | Base, Arbitrum, Arc                         | Stellar mainnet |

USDC only. CCTP moves only USDC, so any other asset could never reach Stellar.

## Score

| Criterion       | Score      | Reason                                                                                                                                                     |
| --------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Working product | 26/30      | Every rail runs on testnet. The main risk is Circle attesting a message from Stellar that carries no USDC, which is checked on day 1 with a fallback ready |
| Innovation      | 24/25      | Nothing found lets a Stellar wallet control funds on EVM chains through CCTP messages, or brings x402 revenue from EVM chains to Stellar without custody   |
| Market fit      | 24/25      | It goes after the measured gap: Stellar sellers reach Base's x402 buyers with only their Stellar wallet                                                    |
| Code quality    | 19/20      | Three small immutable contracts with tests, a thin SDK, and clear trust boundaries                                                                         |
| **Total**       | **93/100** |                                                                                                                                                            |

## MVP

| #   | Feature                                                                                                    | Estimate |
| --- | ---------------------------------------------------------------------------------------------------------- | -------- |
| 1   | `RayFactory` + `RayAccount` with message handling and CCTP burn, Foundry tests                             | 1.5 days |
| 2   | `RayRouter` on Soroban with auth, recipient and Leg checks, Rust tests                                     | 1 day    |
| 3   | Website: wallet sign-in with SEP-10, Unified Wallets, API keys, balances and payments read from the chains | 1 day    |
| 4   | `@rayprotocol/x402` SDK + Facilitator + example paid API and Buyer                                         | 1 day    |
| 5   | Withdraw flow: quote, approval, Relayer (fee-bump, Iris, `receiveMessage`, `mint_and_forward`), states     | 1.5 days |

That is 6 days of AI-driven work. Starting Dec 16, the MVP lands by Dec 22 or 23, which leaves the rest for the README, contract addresses and tx hashes on every chain. How judges run the demo will be decided after the build.

## Day-1 checks

1. Circle Iris attests a message from Stellar testnet that carries no USDC, and it can be delivered on Base Sepolia. If not, switch to the SEP-53 fallback in [ADR 0001](adr/0001-owner-approves-withdrawals-with-a-cctp-message.md).
2. Find the `finalityThresholdExecuted` that Circle gives a message from Stellar, which decides which factory handler runs.
3. One Fast Transfer from Base Sepolia to a G… and a C… address through `CctpForwarder`, with the fee from Iris.
4. A payment through Ray's Facilitator to a Receiving address with no code, on each of the three chains.

## Out of scope

- Passkeys
- Paying with Stellar USDC (a Seller can add a stock Stellar x402 option itself)
- Assets other than USDC
- Withdrawing to EVM chains
- Automatic sweeps
- Solana buyers
- A platform fee
- The audit
