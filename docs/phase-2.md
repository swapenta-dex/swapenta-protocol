# Phase 2: contracts and local tests (2026-12-29)

Nothing is deployed. **These contracts have not been audited by a third party and must not hold real funds.**

| Contract | Role |
|---|---|
| `SwapentaFactory` | Creates one pair per token pairing; stores the treasury address |
| `SwapentaPair` | One pool: pricing, reserves, fees |
| `SwapentaLPToken` | Share token inherited by each pair, with permit |
| `SwapentaRouter` | User entry point: minimums, deadlines, native QMS, multi-hop |
| `WQMS` | Wrapped QMS, backed one to one, no owner |

## Results

- 59 of 59 contract tests pass. Fuzz tests use 1,000 runs by default, and an earlier run at 20,000 also passed.
- Five invariants hold over 25,600 random actions each: the pool is solvent, share value never falls, the router keeps nothing, the treasury gets exactly 0.05%, and the pool never empties.
- 36 of 36 bugs planted on purpose were caught by the tests.
- The full user journey passes on a local fork of QMS Testnet.
- Slither: no finding needs a code change. See below.

Attacks covered: reentrancy into every pair function and the router, read-only reentrancy, first-deposit inflation, sandwiching past the minimum, fee dodging by splitting, taking accrued fees, balance flooding, a treasury that a token refuses to pay.

## Slither notes

- `reentrancy-balance` (High) in `SwapentaRouter._swap`: intended. The recipient's balance is read before and after so the minimum holds for unusual tokens. Router and pair are both locked. Someone could only raise the measured amount by sending the recipient more tokens.
- `incorrect-equality` (Medium): comparisons with zero that reject empty operations or detect the first deposit.
- `unused-return` (Medium): the router trusts measured balances over the returned amount.
- Low: external calls in multi-hop loops, and zero checks done in the factory or allowed on purpose to cancel a proposal.

## Known limits

- Tokens that lower balances by themselves (negative rebases) are unsupported.
- Fee-on-transfer tokens can be sold through `swapExactInput`, but liquidity minimums do not account for their fee.
- Anyone can create a pool with a malicious token. The app needs a curated token list and warnings.
- Tokens sent straight to a pair or the router without the proper call are lost or claimable by others.
- A user who sets a loose minimum can still be sandwiched. The app must set safe defaults.
