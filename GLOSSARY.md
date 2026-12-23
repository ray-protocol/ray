# Glossary

Ray lets API sellers on Stellar get paid by x402 buyers on EVM chains and on Stellar into one Unified Wallet that only their Stellar account controls. The sellers then bring the USDC home to Stellar.

## Language

### Parties

**Seller**:
A person or company that sells access to an API and is paid through one or more **Unified Wallets**.
_Avoid_: Provider, merchant, user

**Buyer**:
A person or AI agent that pays a **Seller**'s API per request over x402.
_Avoid_: Customer, client, payer, agent (on its own)

**Owner**:
The one Stellar wallet account that controls a **Seller**'s **Unified Wallets**. Only the Owner can approve a **Withdrawal** or issue an **API key**.
_Avoid_: Signer, admin, passkey

### Money

**Agentic payment**:
A payment that a **Buyer**, often an AI agent, makes per request to a **Seller**'s API, with no human step. Ray supports one protocol for it now, x402, and MPP comes later.
_Avoid_: x402 payment (for the product), micropayment

**Unified Wallet**:
One receiving identity of a **Seller**, with its own **Receiving address**. Buyers on every supported chain pay into it, and only its **Owner** can move what it holds. It has no key of its own. Each Owner numbers its Unified Wallets 0, 1, 2, …, and that number fixes the **Wallet ID**. Code calls the number `index`.
_Avoid_: Agent, account, vault

**Wallet name**:
The label that an **Owner** gives to a **Unified Wallet** so that it can find the wallet in the app. Only the Owner sees it, and the Owner can change it at any time. Two Unified Wallets can have the same Wallet name. It never changes the **Wallet ID** or the **Receiving address**.
_Avoid_: Label, alias, title

**Wallet ID**:
The public ID of a **Unified Wallet**, for example `ray_5kq3…`, safe to ship in code. It fixes the **Receiving address** and the **Owner**, and it never changes.
_Avoid_: agentId, name, handle

**Receiving address**:
The address where **Buyers** pay one **Unified Wallet** on one chain. It is the same on every EVM chain, and each other kind of chain has its own. It can receive USDC before anything is deployed there.
_Avoid_: Deposit address, payTo, smart account

**Withdrawal**:
Moving USDC from one **Unified Wallet**, on one or more chains, to one Stellar address, with one approval by the **Owner**.
_Avoid_: Sweep, payout, cash out

**Leg**:
The part of a **Withdrawal** that runs on one chain. Each Leg succeeds or fails on its own.
_Avoid_: Transfer, step, sub-withdrawal

### Integration

**Environment**:
One whole copy of Ray: its own hosts, database, **API keys** and chains. Ray has a testnet environment, and a mainnet environment comes after the audit. An API key works in one environment only.
_Avoid_: Network, stage, mode

**API key**:
A secret that an **Owner** issues for its servers to present to Ray's **Facilitator**. It belongs to the **Owner**, not to a **Unified Wallet**.
_Avoid_: Token, access key

**Facilitator**:
The service that checks and settles a **Buyer**'s payment on the Buyer's own chain and pays its gas. A **Seller** can use Ray's Facilitator or another one, such as CDP's. The chains a Seller is paid on are the chains its Facilitators support.
_Avoid_: Settler, payment server

**Relayer**:
The part of Ray that carries a **Withdrawal** after its **Owner** approves it. It pays the Stellar fee and the gas on each chain, and finishes each **Leg**. It takes no part in a **Buyer**'s payment, which is the **Facilitator**'s work.
_Avoid_: Bridge, sponsor, settler
