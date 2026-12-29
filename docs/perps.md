# Perps: study, architecture and demo

Status: **interface and rules engine only, with real published prices and pretend money.** No perps contract has been written or deployed. The checks were made on 29 December 2026.

## What the network offers today

| Need | Found | Consequence |
|---|---|---|
| Price oracle | No code at the usual Pyth addresses, no explorer match for oracle, Pyth, Chainlink or RedStone, and QMS is absent from [Pyth's EVM list](https://docs.pyth.network/price-feeds/core/contract-addresses/evm). This is a search, not proof that none exists. | **Blocker.** Ask the QMS team. |
| Block time | 10.05 s on average over 1,000 blocks; final about two blocks later | An on-chain order book would be too slow. Liquidations can lag a block or more, so leverage must be modest. |
| Execution | EVM, 36M gas per block, 16.7M per transaction, Multicall3 and CREATE2 present | Ordinary Solidity contracts fit. No protocol change needed. |
| Stable collateral | Only our own test tokens | Enough for a testnet pilot, not for anything real. |
| Durability | The testnet can be reset; its finalisers are a permissioned set | Pilot state must be disposable. |

## Choice: oracle-priced pool with two-step orders

| Model | Example | On QMS |
|---|---|---|
| Order book on its own chain or matching engine | Hyperliquid, dYdX | Needs sub-second blocks or an off-chain engine that users must trust, plus market makers. Rejected. |
| Virtual AMM | Early Perpetual Protocol | No oracle for fills, but price drifts from the market and funding must drag it back. Rejected. |
| **Liquidity pool priced by an oracle** | GMX | Works at 10 s blocks and needs no market makers. **Chosen.** |

1. The trader sends a request with collateral and a worst acceptable price.
2. A keeper executes it with a signed oracle price dated **after** the request. Nobody can trade on a price they have already seen.
3. A price outside the limit, or no execution in time, returns the collateral. The trader can cancel after a timeout even if every keeper is offline.

[GMX documents the same request and execution split](https://docs.gmx.io/docs/trading/v2). We use the idea, not its code, whose licence is restrictive.

**The cost of this model:** liquidity providers are the counterparty. When traders win, the pool pays. Open interest caps, funding and a utilisation fee limit that risk; they do not remove it.

### Contracts to write later

| Contract | Job |
|---|---|
| `PerpsVault` | Holds collateral and liquidity, separate from the swap pools. A perps failure cannot reach them. |
| `PerpsMarket` | Positions, margin, funding index, open interest caps |
| `PerpsOrders` | Requests, execution, expiry, cancellation |
| `PerpsLiquidator` | Anyone can liquidate and earn a fee |
| `IPriceSource` | Adapter: price, confidence and time. Rejects stale, uncertain or future prices. |

### Oracle

- **Preferred:** a pull oracle such as Pyth or RedStone, once officially deployed on QMS. Developers report that running Pyth on an unlisted chain also needs a [matching Wormhole receiver setup](https://dev-forum.pyth.network/t/pyth-hermes-custom-evm-chain-integration-issues/801), so this needs the provider, not only us.
- **Testnet pilot only:** a feed signed by several keys we run, labelled as a test feed. It is a trusted party and must never hold real value.
- **Never:** Swapenta pool reserves. One trade can move them.

### Funding and liquidation

- Funding moves from the crowded side to the other, in proportion to the open interest imbalance, with a cap per hour. It is stored as a running index so no loop over positions is needed.
- A position is liquidatable when margin plus profit minus funding is below maintenance margin.
- At 10 s blocks a price can move across two or three blocks before a liquidation lands. The demo allows 20x to show the interface. **Start real contracts at 5x to 10x**, and set the limit from measured price moves and keeper delay.
- Bad debt goes to an insurance balance first, then to the pool. Profitable positions may be reduced in an extreme case; users must be told so before trading.

## What is built

| Part | File |
|---|---|
| Rules: margin, fees, funding, liquidation, triggers, settlement | `lib/perps.mjs`, integers only, no clock or network |
| Price history, candles, demo funding | `lib/perps-feed.mjs` |
| Parameters per network | `config/perps.json` |
| The interface a venue must provide | `web/src/lib/perps/venue.ts` |
| Demo venue | `web/src/lib/perps/demo.ts`, stored in the browser |
| Screen | `web/src/components/perps/` |

The demo already follows the chosen model: orders wait for the next 10 s block, fill at its price, and are cancelled past the limit. The same integer rules can be used to test future contracts against.

| Venue member | On chain |
|---|---|
| `account()` | Position and order reads, history from events |
| `quote`, `candles` | Oracle provider's API for display; the contract verifies its own signed price |
| `submit` | Approval, then a request in `PerpsOrders` |
| `setTriggers` | Trigger orders in `PerpsOrders`, executed by keepers |

`quote` and `funding` are synchronous. A venue keeps the latest values it received and returns those.

**Safeguards.** The build fails if demo perps are enabled on mainnet, or if any mode other than `demo` or `off` is set.

**Simplifications.** Funding follows an invented schedule, because one browser has no real imbalance. There is no price impact, utilisation fee, open interest cap or insurance balance. Triggers and liquidations are checked once per block and are settled when the page is open, using the prices of the time that passed. The balance is not tUSDT and has no link to the wallet.

### Prices in the demo

Requested by the owner: CoinGecko's keyless public API, called from the visitor's browser. No key is stored anywhere.

- One call a minute covers all markets. The source allows about 5 calls a minute per IP address and says this tier is not meant for production, so visitors behind one mobile network can hit the limit.
- Prices are in US dollars and are treated as USDT.
- It publishes 30-minute candles for one day and 4-hour candles for 30 days, so the chart offers 30m, 1h, 4h and 1D. Shorter candles would have to be invented.
- Trading pauses when prices are older than five minutes. After an absence, 5-minute or hourly history is loaded before positions are settled, so a liquidation can miss a brief spike.
- **This is a display feed, not an oracle.** It is unsigned and slow. Contracts must never use it.

## Gates before any contract holds value

1. An oracle officially available on QMS, with written confirmation.
2. A written model of funding, open interest caps and the insurance balance, tested against past market crashes.
3. Contracts with unit, fuzz and invariant tests, checked against `lib/perps.mjs`.
4. A testnet pilot with test tokens, at least two independent keepers and keeper-outage drills.
5. An independent audit, separate from the swap contracts' audit.
6. Legal advice. Leveraged derivatives are regulated or banned for retail users in many countries.
7. The owner's explicit approval.
