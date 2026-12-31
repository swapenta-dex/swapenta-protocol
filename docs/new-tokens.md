# New test tokens and the old ones

**Status: live on QMS Testnet since 31 December 2026.** Steps 1 to 5 of the migration below are done, except that only the QMS and USDC pool has had a test withdrawal. Results: [tests on testnet](testnet-tests-2026-12-31.md).

## What changes

| Before | After |
|---|---|
| tUSDT, tUSDC, tETH and tBTC in the main list | USDT, USDC, WETH and WBTC in the main list, with the same pictures |
| Pools against tUSD | New tokens have pools against QMS only |
| One set of prices, totals and statistics | Two that never mix: the new market in USDC, the old one in tUSD |
| | The four old tokens move to "Old tokens". Their pools, addresses and Remove buttons stay |

QMS and tUSD keep their addresses. No contract is deployed, changed or removed.

## The new tokens

| Token | Address | Name on chain | Decimals |
|---|---|---|---|
| USDT | `0x5D1386fC130143F92511bC2D18124D3E414ed429` | Tether USD | 6 |
| USDC | `0xDd4D61DF875cc613E1372c78827a5F4C2741bf11` | USD Coin | 6 |
| WETH | `0x43D7c8434A5290a32C8725224870ad6f85132a31` | Wrapped Ether | 18 |
| WBTC | `0x5eBfE302200a5b22E182a5C0D10444Fe44b2A678` | Wrapped Bitcoin | 8 |

Name, symbol, decimals and code were read from the network on 31 December 2026. The source is published on QMSScan. We did not find these addresses in the QMS documentation that we read, so the app does not call them official.

## The minting risk

The wallet `0xD83a953b8af73e9198e58f23F0ca46c0A8D87Dff` can mint any amount of all four. In a test on a local copy, minting one million USDC and selling it took 19.999 of the 20 QMS in a pool.

**We cannot remove this risk.** Only the issuer can, by giving up the right to mint. What we do instead:

- A warning wherever these tokens are traded or pooled, with their address and issuer.
- Adding liquidity needs a box to be ticked that names the risk.
- The app and documents never call them safe, trusted or official.
- `npm run check-live` fails if their code, name or issuer changes.
- Keep these pools small. Add only what you can lose.

## Free tUSD

Anyone can take 1,000 tUSD a day for free, so:

- The app has no tUSD pool for the new tokens, and opens none.
- No single trade can go from tUSD or an old token to a new one.

It can still be done in two trades through the QMS and tUSD pool. In a test, one free claim became 1.83 QMS, then 0.83 of the 10 USDC in a pool. The limit is the 5.25 QMS which that pool holds.

## Prices

- A pool price comes only from trades on Swapenta. QWAP prices are not read, shown or used.
- Whoever opens a pool sets its first price. If it differs from other places, others will trade against it until it does not.
- A pool with less than 1 USDC, or 1 tUSD, on that side sets no price. After liquidity is withdrawn a few units stay locked, and their ratio means nothing.
- Dollar prices are those of the real coins, for reference.

## Migration

Each step needs the owner's approval.

1. Push the code and wait for the checks.
2. Publish the website. The four new pools show "Not open yet". Old pools keep working from the first minute.
3. The owner gets a small amount of the new tokens by swapping free test QMS elsewhere.
4. The owner opens the QMS and USDC pool first, because it sets the prices of the new market. The others follow.
5. Test each pool with a small swap and a small withdrawal.
6. Decide later whether to withdraw the old liquidity. There is no deadline.

**Liquidity does not move by itself.** Old liquidity stays in the old pools until its owner withdraws it, and it cannot be turned into the new tokens.

**To go back**, publish the previous website. Nothing on chain needs undoing.

## Files

- `config/outside-tokens.json`: the four tokens, their code hashes and issuer.
- `lib/markets.mjs`: which tokens may pair, and which market each pool and trade belongs to.
- `config/tokens/testnet.json`: generated from the file above and the first test tokens.
