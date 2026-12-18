# @rayprotocol/website

Ray's website, a React app on Workers Static Assets. A Seller connects its Stellar wallet with Stellar Wallets Kit and signs a SEP-10 challenge, and that wallet becomes the Owner. Nothing goes on-chain. The Owner then creates up to 3 Unified Wallets, creates and revokes API keys, and copies the code for its x402 server.

The website calls the Facilitator Worker for sign-in, Unified Wallets and API keys ([ADR 0011](../../docs/adr/0011-the-facilitator-worker-signs-owners-in-for-the-website.md)). The session is a one-hour token in `sessionStorage`. The Wallet ID and the Receiving address come from `@rayprotocol/x402` on the Facilitator, so they are the SDK's.

```sh
vp run dev     # http://localhost:5173, with the Facilitator on http://localhost:8787
vp run build   # .cloudflare/output
vp run deploy
```

| Build variable     | What it is                                                 |
| ------------------ | ---------------------------------------------------------- |
| `VITE_RAY_API_URL` | The Facilitator's URL. Defaults to `http://localhost:8787` |

The Facilitator gives CORS headers only to its `WEBSITE_ORIGIN`, so set that to the website's origin when you deploy.

Components in `src/components/ui` come from the shadcn CLI (`components.json`, Base UI, the Lyra style), and the lint skips them. The website has no automated tests. The Facilitator's tests cover the routes it calls.
