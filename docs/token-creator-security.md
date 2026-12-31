# Token Creator: tests and security

**Not deployed. Not independently audited.** This is an internal, AI-assisted review of code that exists only in this repository. Date: 31 December 2026.

## What was built

| File | Job |
|---|---|
| `contracts/src/creator/SwapentaTokenCreator.sol` | Checks the input, creates a token, records who made it |
| `contracts/src/creator/CreatedToken.sol` | OpenZeppelin's ERC-20 with one mint in its constructor |

OpenZeppelin Contracts 5.6.1, the newest release on that date. The installed package is locked to the checksum that the npm registry publishes. Solidity 0.8.30. The live contracts did not change.

## Results

| Test Name | Expected Result | Actual Result | PASS/FAIL |
|---|---|---|---|
| Whole supply goes to the creator | 100%, nothing to anyone else | 100% | PASS |
| Supply after creation | Never changes | Unchanged over 150,000 random actions | PASS |
| More tokens cannot be minted | No such function | None in the code | PASS |
| Hidden powers | 24 known kinds refused for 3 callers | All refused | PASS |
| Functions in the compiled code | Only the expected 9 and 6 | Exactly those | PASS |
| Calls to other contracts, borrowed code, self-destruct | None | None | PASS |
| Supply limits | 1 to 1e15 accepted, others refused | As expected | PASS |
| Names and symbols | Only plain characters | All 256 byte values checked, 62 accepted | PASS |
| Transfers | Exact amounts, no tax | Exact | PASS |
| Approvals | Never exceeded, can be removed | As expected | PASS |
| Reentrancy | Nothing gained | 2 router calls refused, supply unchanged | PASS |
| Several wallets | 9 separate tokens from 3 wallets | 9, each with its owner | PASS |
| Second pool for the same pair | Refused in both orders, for 3 users | Refused | PASS |
| Someone else opens the pool first | The creator loses nothing | Nothing beyond rounding | PASS |
| Swap and liquidity with the live contracts | Works against tUSD and QMS | Works on a local copy of the network | PASS |
| Largest supply in a pool | Fits | Fits | PASS |
| Deeper random tests | 20,000 inputs each, no failure | No failure | PASS |
| Slither, after the final change | No unreviewed high or medium result | None. No result of any level in the new files | PASS |
| Deliberate faults | All noticed | 28 of 28 | PASS |
| All contract tests | 94 pass | 94 pass | PASS |

The deliberate faults were made in a temporary copy. They included a hidden mint function, a transfer tax, a wrong limit and a missing record. Each made at least one test fail.

Slither first reported one high result: the list of a creator's tokens looked as if it was never filled. It was a false alarm caused by filling the list through a shortcut. The code was rewritten more directly and the result disappeared. Nothing was hidden or ignored.

## Analysis

- **No administrator.** Neither contract has an owner, a setting or an upgrade path. Swapenta has no power over a created token.
- **No money.** Neither contract accepts QMS through a normal payment. QMS forced in by other means would stay there forever and change nothing.
- **Reentrancy.** Creating a token runs only our own code, and transfers never call the receiver. The router and pools have their own locks.
- **Address.** It depends on the user, their own count and their input. Other users cannot shift it.
- **Record.** `isCreated` proves where a token came from. It does not mean that the token is safe.

## Remaining risks

| Risk | Level on testnet | Who can reduce it |
|---|---|---|
| The creator holds everything, and can sell or withdraw liquidity | Expected | The app, with warnings. The contract cannot |
| Two tokens can have the same name, or copy a known one | Low | The app, by refusing known symbols and showing the address |
| The rule "tUSD and QMS only" is not enforced on chain | Low | The app. Anyone can open other pools directly in the live factory |
| Anyone can create many tokens | Low | The app has no public list |
| A bug cannot be paused or fixed in place | Low | Stop using the contract and deploy a corrected one |
| The code does not stop someone from deploying it on another network | Low | Our deployment tools refuse mainnet |
| A mistake in a name or supply is permanent | Low | A preview before signing |
| The review was made by the same author as the code | Real | An independent audit |

## Not done

- No deployment, and no test with a real wallet.
- No app page, import box or warnings. Those are the next stage.
- No check that QMSScan recognises the source of later tokens after one is verified.
- No independent audit.

Repeat the tests with `forge test --match-path "test/TokenCreator*.sol"` in `contracts/`, and `npm test`.
