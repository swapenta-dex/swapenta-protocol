# Architecture

The diagram is in the [README](../README.md#architecture). This page explains the parts.

## Contracts

| Contract | Job |
|---|---|
| `SwapentaFactory` | Creates one pool per pair of tokens and names the treasury. The treasury can be changed in two steps, by the current treasury and then the new one. This is its only admin power |
| `SwapentaPair` | Holds a pool's two tokens. It is also that pool's LP token. Treasury fees are kept apart from the reserves |
| `SwapentaRouter` | What the app calls. It moves tokens, follows a route, wraps and unwraps QMS, and enforces the user's limits and deadline. It keeps no funds |
| `WQMS` | Wrapped QMS, redeemable one for one |
| `TestTokenKit` | Creates the five test tokens and gives out small daily amounts. Test networks only |

Pools price by the constant product formula. None of these contracts can be upgraded.

## What happens in a swap

1. The app reads the pools from the RPC and computes the quote with `lib/amm.mjs`, the same maths as the contract.
2. The user sees the price impact, fee, route and the least they can receive.
3. If needed, the wallet approves the exact amount, not an unlimited one.
4. The app simulates the transaction. One that would fail never reaches the wallet.
5. The wallet signs and sends it. The router reverts if the result is below the user's limit or the deadline has passed.
6. The app shows Executed when the block is mined, and Final only when the network's `finalized` block has reached it.

## Outside services

| Service | Used for | If it stops |
|---|---|---|
| QMS Testnet RPC | Balances, pools, quotes, transactions, finality | Swaps stop. Quotes already loaded stay visible |
| QMSScan API | History and analytics | Those pages say so. Swaps continue |
| CoinGecko, then Coinbase | Reference prices | "Unavailable" is shown. Swaps continue |
| CoinGecko | Prices for the perps practice screen | Practice trading pauses |
| Cloudflare Pages | Hosting | The site is offline. The contracts are unaffected |

The browser is told by a content security policy to contact only these addresses.

## Configuration

Each network has its own file in `config/networks/`, token list in `config/tokens/` and addresses in `deployments/`. The app is built for one network at a time. Mainnet is switched off, and the deployment tooling refuses it until there is a published audit, matching code and a signed approval from the owner.
