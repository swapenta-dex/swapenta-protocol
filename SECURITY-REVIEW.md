# Internal security review

Date of review: 29 December 2026
Network: QMS Testnet

> This was an internal review, carried out with the help of AI. **It is not an independent security audit.** Swapenta has not been audited and holds no audit certificate. The contracts must not be used with real funds.

## Scope

The review covered the factory, pair, LP token, router, pricing library and wrapped QMS contracts as deployed on QMS Testnet. The code of the live contracts was compared with this repository and matches it.

The web app received a limited check: slippage limits, token approvals, security headers and exposed secrets. The perps section is a demo with no contracts, so it was outside the scope.

## Method and results

| Check | Result |
|---|---|
| Contract tests | 66 of 66 pass, including security tests and fuzz tests |
| Deeper fuzz run | 20,000 random inputs per fuzz test, no failure |
| Invariant tests | 200,000 random actions for each of 5 core rules, no failure |
| Static analysis | Slither run and every result reviewed |
| Production dependencies | No known vulnerability reported by `npm audit` |

62 of the 66 tests are in this repository. The other four were written for this review and are being kept private for now.

The five core rules are: a pool can always cover what it owes, the value of a pool share does not fall through trading, the router keeps no funds, the treasury receives exactly its fixed share, and a pool never empties completely.

## Observations

The review found no critical or high severity issue. That does not prove that none exists. It recorded five observations:

| # | Area | Severity | Plan |
|---|---|---|---|
| 1 | Restrictions that outside token issuers can place on their own tokens may affect withdrawals from pools holding them | Medium for mainnet | Priority for version 2 |
| 2 | Handling of unusually large token balances | Low | Version 2 |
| 3 | Tokens that charge a fee on transfer | Low | Version 2 and token listing rules |
| 4 | Rounding in very small pools | Informational | Version 2 |
| 5 | Wording about withdrawals on the website | Low | Corrected text prepared |

Test tokens have no value, so no real funds are at risk on the current deployment. Technical details will be shared with an independent auditor, and published once the issues are resolved.

## Before any mainnet launch

1. Resolve the observations in a new contract version.
2. Move the treasury to a multi-signature wallet.
3. Complete an independent audit of the final code.
4. Fix and re-test anything the audit finds.
5. Make a written go or no-go decision.

No mainnet launch date is promised.
