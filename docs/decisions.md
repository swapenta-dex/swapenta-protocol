# Decisions

## Approved by the owner (2026-12-29)

- Name: Swapenta. Domain and trademark availability not checked yet.
- Language: English only, across the app, code and docs.
- Swap fee: 0.30% fixed. 0.25% goes to liquidity providers, 0.05% to the Swapenta Treasury, a separate wallet controlled by the owner. The split is hardcoded and disclosed in the app.

## Approved for phase 2 (2026-12-29)

1. **Foundry for contracts, Next.js for the app.** Foundry has fuzz and invariant testing, the most important tests for an AMM.
2. **Contracts written from scratch.** The x*y=k formula is a public idea; Uniswap V2 code is GPL-3.0 and will not be copied. OpenZeppelin (MIT) provides ERC-20 and guards.
3. **LPToken is its own file, inherited by Pair.** Each pool is its own LP token, which avoids a separate contract with mint rights.
4. **Project-owned WQMS.** The official docs list no WQMS address, and unofficial ones will not be trusted.
5. **Treasury address can be changed in two steps**: the current treasury wallet proposes, the new wallet accepts. This is the only admin power; the percentages cannot change. The treasury wallet itself holds this role, so there is no second admin key. If that key is lost, future treasury fees are lost, but users are unaffected.
6. **No upgrades and no withdrawal pause.** Nobody, the owner included, can lock user liquidity.
7. **Deployment signed in MetaMask** from a private deploy page, so the key never leaves the wallet.
8. **Prices come only from pool reserves**, clearly labelled as test values with no dollar worth.
9. **Product focus:** finality-aware swaps (Executed, then Final), verifiable safety, and a clear trade preview before signing.

- Five test tokens on testnet: tUSD, tUSDC, tUSDT, tBTC, tETH. No project token.
- Logo supplied by the owner (`brand/logo-original.png`).

## Made during phase 2

- **The treasury share is taken from each swap** and held apart from the reserves, instead of being minted as LP tokens later. The amount is exact and easy to verify. Anyone can trigger the payout; only the treasury receives it.
- **No flash swaps.** The pair takes payment first and has no callback, which removes a class of attacks.
- **No on-chain price oracle.** Spot reserves can be manipulated; other contracts must not price from them.
- **One swap function per direction.** Native QMS is handled by `msg.value` and an `unwrap` flag, which keeps the router small enough to audit.
- **Testnet and mainnet are separate configurations of one codebase.** Requested by the owner. Mainnet needs an audit, a signed owner approval and complete official settings before the tooling will deploy.

## Perps (29 December 2026)

- **Interface and rules first, contracts later.** Requested by the owner. Demo only, with a pretend balance.
- **Recommended model: oracle-priced pool with two-step orders**, because QMS has 10 s blocks. Reasons and open questions are in `perps.md`.
- **Chart library: TradingView Lightweight Charts** (Apache 2.0). Its attribution logo must stay visible.
- **No invented order book, volume or open interest.** Funding is labelled as demo; other market figures would suggest activity that does not exist.

## Visual design (29 December 2026)

- The look follows the owner's approved picture, `brand/design-reference.png`: near-black navy, neon cyan to blue actions, violet as the second accent, the logo inside a glowing pentagon.
- Prices and figures in that picture are examples and are not used. Perps leverage stays at 20x in the demo, not the 50x drawn there, for the reasons in `perps.md`.
- **Perps demo prices come from CoinGecko** instead of a simulation, requested by the owner on 29 December 2026. Limits are in `perps.md`.

## New design (2 January 2027)

It replaces the look of 29 December. The owner approved it in a preview before it was published.

- The colours: `#141439` for the background, `#332e8a` for cards, `#a99bf7` for the main buttons and `#f4f1ff` for text. `#3dffa2` is kept for the testnet badge.
- Green means up, buying and long. Red means down, selling and short.
- The home page shows the blocks and the number of open pools as the network gives them, and the fixed fee. The example figures in the approved picture, and its staking card, are not used: staking does not exist here.
- The pentagon is drawn with WebGL directly, without a 3D library, to keep the page light on phones.

## Site version 6 (31 December 2026)

- **Market prices beside pool prices**, requested by the owner. Dollar figures belong to the real coins and are labelled so. Swaps still use pool prices only, which replaces decision 8 for display but not for trading. CoinGecko is asked first and Coinbase if it does not answer.
- **Token pictures** were supplied by the owner. The marks belong to their owners and do not imply a partnership. Names keep the `t` and the word Test.
- **Every push is checked for secrets, vulnerable dependencies and new Slither results.** The live contracts are compared with this code as well.
- **`ws` is held at 8.23.4** because the version Viem asks for has published weaknesses. The website does not include that library.

## 31 December 2026: a backup that only reads

QMS has one official RPC. The QMSScan explorer also answers RPC calls, and its results matched the RPC for pools, balances, code and receipts. It does not answer `finalized` or gas estimates, so it is used for reading only, after the RPC fails. We chose this over a second provider because none is documented by QMS. The cost: during an outage the figures depend on the explorer, and the app says so.

## 31 December 2026: outside test tokens, and two markets

The owner chose to list the test tokens used elsewhere on QMS Testnet, and to keep our first ones as old tokens. The new ones pair with QMS only: against tUSD, which is free, one daily claim took 91 of 100 USDC from a pool in a test. Prices and totals are kept apart because 1 QMS is worth about 353 tUSD in the old pools, a figure that means nothing for the new tokens.

## 31 December 2026: a bonding curve instead of a second Token Creator

The owner asked for tokens where the creator receives none and the price starts low. A first design put the whole supply in a locked pool. The curve replaced it because it needs no opening money from the creator. The goal is $10,000, set by the owner, and the $500 price for 1 QMS is made up, so that 20 test QMS are enough to test the move. Reasons and risks are in [bonding-curve.md](bonding-curve.md).
