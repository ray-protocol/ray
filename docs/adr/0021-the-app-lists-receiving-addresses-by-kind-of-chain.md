# The app lists Receiving addresses by kind of chain

A Unified Wallet has one Receiving address for each kind of chain, and every chain of that kind pays into the same address. The app's wallet page and its Withdraw page therefore list one row for each kind in `RAY_CHAINS`, in the order that the kinds first appear. A row shows the mark of the kind, its name, the chains that share the address, and the address with a copy button. The Wallet ID is the first row of the wallet page.

`apps/app/src/components/brand/chain-kinds.tsx` holds the one table that the UI needs for a kind: its name and its mark. The table is a `Record` over `RayChain["kind"]`, so a new kind of chain in core does not compile in the app until the table has an entry for it.

Adding a chain of a kind that exists, such as another EVM chain, needs no change in the UI. The chain's logo joins the stack in the row of its kind. Adding a new kind of chain needs three changes: the kind and its address derivation in core (`receivingAddressOn`, `walletAddressOn`, `WalletAddresses`), the entry in `chain-kinds.tsx`, and the chain's logo.

## Considered Options

- **One field for each chain:** rejected. Four chains on three EVM networks would show one address three times.
- **Tabs, one for each kind:** rejected. Tabs hide the address of every other kind, and they stop fitting at about five kinds. A list scales down the page and shows every address at once.
- **A list that is written by hand for EVM and Stellar:** rejected. It is what the page had, and each new kind would need a new block of markup.

## Consequences

- `WalletAddresses` in core still has one field for each kind. It grows with each new kind, and `walletAddressOn` should become an exhaustive `switch` when the first new kind arrives.
- The wallet page and the Withdraw page use the same component, so the two pages cannot disagree about an address.
