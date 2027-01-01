# Bonding curve

**Status: Implemented, Tested.** The contracts were deployed on QMS Testnet on 31 December 2026: `SwapentaCurve` at `0xD6BA2348eE24fd0611085e2451d2D5B370a6FdBC` and `TestReferencePrice` at `0xd8Bd4b82415ecd13798e6463D67c62A4d3FBA64E`. A token went from its creation to a locked pool [on the live network](testnet-tests-2026-12-31.md#bonding-curve) that day, with three people. Nobody outside the project has audited the contracts.

## How it works

1. Anyone creates a token with a name and a symbol, and pays only the network fee. The supply is fixed at 1,000,000,000. The creator receives none and buys like everyone else.
2. The token starts on a curve. 800 million are for sale. Each purchase raises the price and each sale lowers it. From start to goal the price rises 16 times.
3. The QMS paid stays in the contract, counted separately for each token, and pays anyone who sells back.
4. When the QMS held for a token reaches its goal, that same purchase moves everything to a normal Swapenta pool: all the QMS and the other 200 million tokens. The pool opens at the curve's last price.
5. The pool's liquidity goes to `0x000000000000000000000000000000000000dEaD`, so nobody can withdraw it.

## The goal

The goal is **$10,000** of QMS held for a token. The contract turns it into an amount of QMS once, when the token is created, and never changes it for that token.

| Setting | Value |
|---|---|
| Price used on testnet | $500 for 1 QMS. A made-up number, not a market price |
| Goal | 20 QMS. It is counted as $10,000 only by the made-up price. That is a calculation, not a real value |
| Fee | 0.30% of each trade on the curve, all to the treasury |
| Fee in the pool afterwards | 0.30%, as in every pool: 0.25% to liquidity and 0.05% to the treasury |

The owner chose this price on 31 December 2026 so that the faucet is enough to test the move. The move happens inside the purchase that brings the reserve to 20 QMS. Fees do not count, so buyers pay about 20.06 QMS in total, and the last millionth of the goal is not waited for.

`TestReferencePrice` holds the made-up price. It refuses to be deployed on any network except QMS Testnet, and nobody can change it.

**Why the goal is fixed in QMS.** The share for sale, the share for the pool and the opening price all depend on it. If it followed a live price, the pool could open far from the curve's last price, and a wrong or missing price could block trades. The cost: if QMS rises or falls after the token is created, the pool opens with more or less than $10,000.

**What mainnet needs.** An independent QMS/USD price, which does not exist today. It must come from a provider we do not control, use several liquid markets, say when it was last updated, and be compared with a second source. The contract already refuses a price that is zero, older than one hour or dated in the future. The one-hour limit must be checked against how often the chosen provider updates. Prices in small pools, QWAP and ours included, can be moved with little money and must not take that place.

## Who can do what

| Who | Can | Cannot |
|---|---|---|
| Treasury | Receive the fees | Take QMS held for a token, stop trading, change a fee, a goal or a price |
| Creator | Choose the name and symbol, and a [picture](token-pictures.md) | Get free tokens, mint, freeze, take tokens back |
| Anyone | Buy, sell, and send the waiting fees to the treasury | Open or add to the pool before the goal |
| Swapenta | Nothing. There is no owner, pause or upgrade | Fix a mistake in the contract. A new one would be needed, and the app would point to it |

## Protection for users

- Nobody except the curve can put tokens in the pool before the goal. If that rule ever failed, a second check would stop the move, and everyone could still sell.
- The token refuses transfers to its own address and to the curve, where they would be lost.
- The contract always holds at least the QMS of every token plus the fees that wait. Tests check this after random trades.
- Every trade carries a slippage limit and a deadline. If the price passes the limit, nothing happens.
- A purchase larger than the goal needs pays only what is missing. The rest comes back in the same transaction.
- If the treasury could not receive QMS, only the fees would wait. Trading and moving would go on.
- If the price source stopped, no token could be created. Existing tokens would trade as before.
- An approval to sell covers only the amount entered.

## The chart

`lib/curve-history.mjs` rebuilds every price from the `Created`, `Bought` and `Sold` events, which the app reads from QMSScan because the public RPC searches only 100 blocks at a time. The number above the chart comes from the chain itself, so it stays right when the explorer is late or off.

- **Market cap** is the price of one token times all 1,000,000,000 tokens. It starts at 6.25 QMS and a token moves to its pool at 100 QMS. With the test price these are $3,125 and $50,000. Nobody could sell all tokens at that price.
- **The goal and the market cap are different numbers.** The goal of 20 QMS is what buyers have paid in. The market cap is larger because it counts every token.
- **After the move** the chart continues with the swaps in the token's pool, using the reserves that the pool writes down with each swap. A pool has no lowest price, so a token can fall below its launch price there. Adding or removing liquidity does not change the price and is left out.
- A period without trades has no candle, and a candle opens where the one before it closed.

## Decisions

- **One contract holds every token's QMS**, with a separate count for each. This is cheaper than one contract per token. The cost is that a mistake would reach all of them.
- **The last millionth of the goal is not waited for.** A test showed that a tiny remainder could make later purchases fail and block the move.
- **The token refuses transfers to its own QMS pool before the goal.** Otherwise anyone could open that pool early at a false price.
- **The move is part of a purchase**, so no server or key is needed to start it.

## Risks that remain

- **Price.** Early buyers can sell to later ones. Most tokens on curves like this lose most of their value, and nothing here prevents that.
- **Sniping.** A program can buy first. One wallet can also be many wallets, so no limit per wallet is offered as a protection.
- **Trades around yours.** Someone can still buy before you and sell after you, inside your slippage limit.
- **Names and pictures.** The app refuses known ones, but the contract cannot. The full address is the only identity.
- **No repair.** A mistake in the contract would need a new contract.
- **A pool on another exchange.** Only the token's own Swapenta pool with QMS is held back before the goal.

The [simulation](study/bonding-curve-simulation.mjs) that led to these numbers can be run with `node docs/study/bonding-curve-simulation.mjs`.

## Review before deployment, 31 December 2026

A line-by-line review by the project itself found one critical flaw that 176 passing tests had missed: the rule that keeps the pool closed before the goal could be passed by a stranger. It was never deployed. The rule now looks at who is calling, the move has a second check, and a new test tries random hostile calls with any sender, address and amount. That test finds the old flaw by itself.

| Test | Expected | Actual | Result |
|---|---|---|---|
| All contract tests | All pass | 201 of 201 | PASS |
| 300,000 random hostile calls for each rule, at 20,000 QMS and at 20 QMS | Pool closed until the move, shares locked, everyone can leave | Always | PASS |
| 31 deliberate mistakes put into the contracts, one at a time | Tests notice each one | 31 of 31 | PASS |
| App and tool tests | All pass | 94 of 94 | PASS |
| Slither | Nothing at high or medium in the new contracts | None | PASS |
| The whole journey in a phone-size browser, at 20,000 QMS and at 20 QMS | All pass | 37 of 37, twice | PASS |
| Pictures in a phone-size browser | All pass | 16 of 16 | PASS |
| Earlier features: new and old pools, DEMO, every page | All pass | 7 of 7 | PASS |
| Add and remove liquidity in QMS/tUSD, DEMO/tUSD and QMS/USDC | All pass | 6 of 6 | PASS |

The browser tests used a local copy of QMS Testnet and a simulated wallet. In the [tests on the live network](testnet-tests-2026-12-31.md#bonding-curve), the owner used the MetaMask app on an iPhone. **No independent audit has been done.**
