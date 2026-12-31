# Architecture

The diagram is in the [README](../README.md#architecture). This page explains the parts.

## Contracts

| Contract | Job |
|---|---|
| `SwapentaFactory` | Creates one pool per pair of tokens and names the treasury. The treasury can be changed in two steps, by the current treasury and then the new one. This is its only admin power |
| `SwapentaPair` | Holds a pool's two tokens. It is also that pool's LP token. Treasury fees are kept apart from the reserves |
| `SwapentaRouter` | What the app calls. It moves tokens, follows a route, wraps and unwraps QMS, and enforces the user's limits and deadline. It keeps no funds |
| `WQMS` | Wrapped QMS, redeemable one for one |
| `SwapentaCurve` | Creates tokens and sells them on a [bonding curve](bonding-curve.md). At the goal it moves a token to its pool and locks the liquidity. It has no owner |
| `LaunchToken` | A token made by the curve. Fixed supply, and no function to mint, freeze or take |
| `TestReferencePrice` | The made-up dollar price of QMS that sets the goal. It works on QMS Testnet only |
| `SwapentaTokenPictures` | One small [picture](token-pictures.md) for each created token, set by its creator |
| `SwapentaTokenCreator` | The first [Token Creator](token-creator.md). Its tokens still work |
| `TestTokenKit` | Creates the five test tokens and gives out small daily amounts. Test networks only |

Pools price by the constant product formula. None of these contracts can be upgraded.

## What happens in a swap

1. The app reads the pools from the RPC and computes the quote with `lib/amm.mjs`, the same maths as the contract.
2. The user sees the price impact, fee, route and the least they can receive.
3. If needed, the wallet approves the exact amount, not an unlimited one.
4. The app simulates the transaction. One that would fail never reaches the wallet.
5. The wallet signs and sends it. The router reverts if the result is below the user's limit or the deadline has passed.
6. The app shows Executed when the block is mined. It shows Final only when the network's `finalized` block has reached that height and the block there is still the one with the transaction. Both answers come from the network's own RPC, never from the backup.

The history list on the portfolio page uses the explorer's block numbers with the network's finalized height. It can be wrong for a moment if the explorer has not noticed a replaced block.

## Outside services

| Service | Used for | If it stops |
|---|---|---|
| QMS Testnet RPC | Balances, pools, quotes, transactions, finality | Balances, pools and quotes come from QMSScan, and a notice says so. Transactions may fail. Nothing is shown as Final |
| QMSScan as an RPC | The backup for reading | Nothing changes while the RPC works. If both stop, loaded data stays visible with a notice, and pages without data show an error |
| QMSScan API | History and analytics | Those pages say so. Swaps continue |
| CoinGecko, then Coinbase | Reference prices | "Unavailable" is shown. Swaps continue |
| CoinGecko | Prices for the perps practice screen | Practice trading pauses |
| Cloudflare Pages | Hosting | The site is offline. The contracts are unaffected |

The browser is told by a content security policy to contact only these addresses.

## Configuration

Each network has its own file in `config/networks/`, token list in `config/tokens/` and addresses in `deployments/`. `npm run build` gathers them into `web/src/generated/networks.json`, which is the only place the app reads them from. The app is built for one network at a time. Mainnet is switched off, and the deployment tooling refuses it until there is a published audit, matching code and a signed approval from the owner.

### Two markets

New and old test tokens never share a price, a total or a trade. `lib/markets.mjs` decides which tokens may pair and which market a pool belongs to. The reasons are in [new-tokens.md](new-tokens.md).

### Adding a network

1. Confirm the chain ID, RPC, explorer and shared contracts in the network's official documentation.
2. Add `config/networks/<name>.json` with `enabled` set to `false`, then run `npm run check -- <name>`.
3. Deploy, record the addresses in `deployments/<name>.json`, and add `config/tokens/<name>.json`.
4. Set `enabled` to `true`, build with `NEXT_PUBLIC_NETWORK=<name>`, and test the whole app there.

No app code changes. A network without recorded contracts is never offered. A chain where coins have a price must be marked `mainnet`, which keeps every mainnet lock in force.

### The backup

`backupReadUrls` lists addresses that answer when the RPC does not. They are asked only after the RPC fails, and only for the calls in `BACKUP_METHODS`. They never estimate, send, or decide finality. The backup is run by the explorer, so it could be wrong or late: the wallet still sends through its own RPC, and the router enforces the user's minimum.
