# Phase 4, part 1: web app (2026-12-29)

Pages: Home, Swap, Liquidity, Pools, Tokens. Portfolio, Analytics, transaction history and Settings come in part 2.

## How it works

- Static files only. The browser talks to the RPC and the wallet, and to nothing else (enforced by the content security policy).
- All networks, addresses and token lists come from `config/` and `deployments/`. Contracts and app are unchanged when mainnet is enabled; only its files are filled in.
- Quotes use `lib/amm.mjs`, the same maths as the contract, over up to three pools. Every transaction is simulated before the wallet opens.
- Approvals are for the exact amount. Price impact of 10% or more needs an explicit confirmation.
- A trade shows five stages. "Final" appears only when the block is at or below the chain's `finalized` block.
- Only listed tokens and pools between them are shown.

## Test tokens

`TestTokenKit` creates tUSD, tUSDC, tUSDT, tBTC and tETH, and lets anyone claim a small amount daily. They are worthless and unrelated to the real coins. Pool ratios are arbitrary round numbers. The kit is for test networks only and has no place in the mainnet files.

The Tokens page shows the deployer a two-step setup: create the tokens, then open five pools.

## Tested

In a phone-sized browser with a mock wallet, on a local fork of the live testnet with the deployed contracts: setup, claim, declined signature, native swap, token swap with approval, exact-output swap over two pools, high-impact guard, adding, creating and removing liquidity. No browser errors, and no sideways scrolling at 360 px.

## Live on QMS Testnet

https://swapenta.pages.dev, used from the MetaMask app on an iPhone. Test token contracts are verified on QMSScan (kit `0xD79d548465882CB323d8916A9366aD5880968D72`).

First live swaps, all from the owner's wallet:

| Block | Sold | Received |
|---|---|---|
| 248832 | 100 tUSDC | 99.69006 tUSD |
| 248838 | 99.073149 tUSD | 0.049383086916185657 tETH |
| 248843 | 100 tUSD | 0.0009969 tBTC |

Checked on chain: each swap set aside exactly 0.05% of the input for the treasury, and every pool holds exactly its reserves plus those fees.

Not yet done on the live network: a swap with native QMS, adding or removing liquidity by hand, collecting treasury fees, and use by anyone but the owner. The QMS pool holds only 0.25 QMS.

## Part 2: portfolio, history, analytics, settings, treasury

- **Source of history.** The public RPC searches at most 100 blocks per request, so pool events and a wallet's transactions come from the QMSScan API. Balances, reserves and finality still come from the RPC. If the explorer is down, history and analytics say so; swapping is unaffected.
- **Recent transactions** are also kept in the browser, so one that is still waiting survives a reload.
- **Values** are in tUSD at current pool prices. They are display figures: one trade can move them, they are not market prices, and no contract uses them.
- **Volume** adds up every pool swap, so a trade through two pools counts in both. Fee totals are volume times 0.25% and 0.05%, valued at today's pool prices, not at the price on the day.
- **Treasury fees** are sent through Multicall3 in one transaction. The button is shown only to the deployer and treasury accounts for tidiness; the contract lets anyone call it and always pays the treasury. QMS fees arrive as WQMS, and Portfolio has an Unwrap button.
- **Limits.** History shows the latest 200 transactions of a wallet, sent directly to the router or test token kit. Analytics covers pools between listed tokens.

Checked in a phone-size browser against a local copy of the live network: QMS swap, fee collection, unwrapping, settings after a reload, explorer outage, and every page at 360 px. Confirmed on the live network on 29 December 2026: QMS swap (block 249141) and removing liquidity (block 249149) and fee collection (block 249370). Not yet done there: unwrapping, and use by anyone but the owner. The contracts have had no independent audit.

- **Phone navigation** is a menu button at the top, requested by the owner. It replaces the bottom bar and also holds Liquidity and Settings. Wider screens show the links as before.
