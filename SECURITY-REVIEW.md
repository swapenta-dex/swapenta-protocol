# Internal security review

Reviewed: 29 December 2026. Checks repeated: 31 December 2026, for version 6.
Network: QMS Testnet

> This was an internal review, carried out with the help of AI. **It is not an independent security audit.** Swapenta has not been audited and holds no audit certificate. The contracts must not be used with real funds.

## Scope

The review covered the factory, pair, LP token, router, pricing library and wrapped QMS contracts as deployed on QMS Testnet. Those contracts have not changed since.

The web app received a limited check: slippage limits, token approvals, security headers and exposed secrets. The perps section is a demo with no contracts, so it was outside the scope.

## Results

| Check | Expected | Actual | Result | Date |
|---|---|---|---|---|
| Contract tests, with security and fuzz tests | 66 pass | 66 pass | PASS | 31 December 2026 |
| Tests for the shared code and security scripts | 80 pass | 80 pass | PASS | 31 December 2026 |
| Deeper fuzz run, 20,000 inputs per fuzz test | No failure | No failure | PASS | 29 December 2026 |
| Invariants, 200,000 random actions for each of 5 rules | No failure | No failure | PASS | 29 December 2026 |
| Slither | No unreviewed high or medium result | None. 22 results, with all 7 high and medium ones reviewed | PASS | 31 December 2026 |
| Live contracts compared with this code | 9 match | 9 match | PASS | 31 December 2026 |
| Secrets in the files and the history | None | None | PASS | 31 December 2026 |
| Known vulnerable packages | None | None, after one package was updated | PASS | 31 December 2026 |

Those 66 tests cover the live contracts. The repository also holds two tests for the outside test tokens, 32 tests for the first Token Creator, which has [its own page](docs/token-creator-security.md), and the tests for the bonding curve described below.

62 of the 66 tests are in this repository. The other four were written for this review and are being kept private for now. Slither's one high result is a pattern used on purpose; the reasons are in [phase-2.md](docs/phase-2.md).

The five rules are: a pool can always cover what it owes, the value of a pool share does not fall through trading, the router keeps no funds, the treasury receives exactly its fixed share, and a pool never empties completely.

### The app, with a test wallet on a local copy of the network, 31 December 2026

| Test | Expected | Actual | Result |
|---|---|---|---|
| Connect a wallet | Address shown | Address shown | PASS |
| Decline a request | Nothing is sent | Nothing was sent | PASS |
| Swap 100 tUSDC to tUSDT | 98.912801 as quoted | 98.912801 | PASS |
| Finality tracking | Ends at Final | Final | PASS |
| Add liquidity | LP shares rise | They rose | PASS |
| Remove 25% of liquidity | Shares fall by 25% | 25.00% | PASS |
| Swap while the wallet is on another network | Refused, nothing sent | Refused, nothing sent | PASS |
| Price services down on the perps page | Practice trading pauses | It paused | PASS |
| Nine pages at four screen widths | No sideways scrolling | None | PASS |
| Swap, add and remove while the network is down | A clear message, nothing sent | Message shown, nothing sent | PASS |
| The network stops after each of the three is sent | The app waits, then shows Final when it returns | It waited, then Final. Each ran once | PASS |
| The network finalizes a different block at the same height | Final is not shown | Not shown, and the app said that the block was replaced | PASS |
| The network and its backup are both down | An error within 15 seconds | 1.1 s when refused, 10.6 s when silent | PASS |

The outages were simulated in the browser. They did not happen on the live network.

### Bonding curve and pictures, 31 December 2026

The three contracts added that day had a review of their own before they were deployed. It read the code line by line and did not rely on passing tests.

- It found one critical flaw in a rule that keeps a token's pool closed before the goal. Every test had passed until then. **It was fixed before anything was deployed**, a second and independent check was added, and so was a test that makes random hostile calls.
- After the fix, 201 of 201 contract tests pass, and so do 300,000 random hostile calls for each rule. 31 mistakes were put into the contracts on purpose, and the tests notice each one.
- The live contracts match this repository byte for byte, apart from constructor values.
- A token then went from its creation to a locked pool [on the live network](docs/testnet-tests-2026-12-31.md#bonding-curve).

The limits are in [bonding-curve.md](docs/bonding-curve.md#risks-that-remain). The most important ones: late buyers can lose most of what they pay, the price of QMS is made up, and a mistake in the contract could not be repaired.

## Observations

These come from the review of the exchange contracts.

The review found no critical or high severity issue. That does not prove that none exists. It recorded five observations:

| # | Area | Severity | Status |
|---|---|---|---|
| 1 | Restrictions that outside token issuers can place on their own tokens may affect withdrawals from pools holding them | Medium for mainnet | Open. Priority for version 2 |
| 2 | Handling of unusually large token balances | Low | Open. Version 2 |
| 3 | Tokens that charge a fee on transfer | Low | Open. Version 2 and token listing rules |
| 4 | Rounding in very small pools | Informational | Open. Version 2 |
| 5 | Wording about withdrawals on the website | Low | Fixed on 29 December 2026 |

Test tokens have no value, so no real funds are at risk on the current deployment. Technical details will be shared with an independent auditor, and published once the issues are resolved.

## Remaining limitations

- No independent person has reviewed the contracts, the bonding curve included.
- The treasury is a single wallet, not a multi-signature wallet. It can receive fees and name its successor. It cannot touch the pools.
- The contracts cannot be changed. Fixes need a new version at new addresses.
- The app depends on one public RPC. The explorer is its only backup, for reading, and could be wrong or late.
- The site's content security policy still allows inline scripts, which the framework uses.
- Only the MetaMask app on iPhone has been used on the live network. Other wallets are untested.
- USDT, USDC, WETH and WBTC in the app are outside test tokens. One wallet can mint any amount of them, which can empty their pools. See [docs/new-tokens.md](docs/new-tokens.md).
- Not tested: many users at once, real or long network outages, and a wide range of real phones.
- The source of the Token Creator, curve, price and picture contracts was verified on QMSScan on 31 December 2026, as an exact match. The source of the pool contracts, and of tokens created on the curve, is not verified there yet. The code of the pools listed in the README was compared with this repository and matches.

## Before any mainnet launch

1. Resolve the observations in a new contract version.
2. Move the treasury to a multi-signature wallet.
3. Complete an independent audit of the final code.
4. Fix and re-test anything the audit finds.
5. Make a written go or no-go decision.

No mainnet launch date is promised.
