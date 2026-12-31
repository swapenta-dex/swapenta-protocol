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

## The pages

Tested on 31 December 2026 against the contract on a local copy of QMS Testnet. Nothing was deployed.

| Test Name | Expected Result | Actual Result | PASS/FAIL |
|---|---|---|---|
| Wrong or misleading input | 12 kinds refused | 12 | PASS |
| Warnings | Four, and a box to accept, before the wallet opens | As expected | PASS |
| Request declined in the wallet | Said so, details kept, nothing sent | As expected | PASS |
| Network down before creating | Nothing sent | Nothing sent | PASS |
| Network down after sending | Waits, then finds the token. Sent once | As expected | PASS |
| Pool before the token is final | Not offered | Not offered | PASS |
| Page closed too early | The token is found again under Import | Found | PASS |
| Addresses to refuse on import | 9 kinds, including a fake USDT and a pool | 9 refused | PASS |
| Import while everything is down | Says that it could not check | As expected | PASS |
| Partners of a created token | tUSD and QMS only, also through a link | As expected | PASS |
| New pools between listed tokens | 6 of 15 pairs refused, 9 allowed | As expected | PASS |
| A pair whose empty pool was opened outside the app | Refused | Refused | PASS |
| Cost of creating a token | Network fee only | Network fee only. Treasury and contract received nothing | PASS |
| Address on the page, in the link and on the clipboard | The same as on chain | The same | PASS |
| Buying a created token | Blocked until the warning is accepted | Blocked | PASS |
| Swap, add and remove with a created token | Amounts as quoted | As quoted | PASS |
| Routes, prices, statistics and totals of listed tokens | Not affected by created tokens | Not affected | PASS |
| Three pages at six widths, from 320 pixels | No sideways scrolling | None | PASS |
| Ordinary build, without the contract | Pages closed, no links, no local address | As expected | PASS |

Decisions made while building:

- **A route never passes through a created token.** Otherwise a user could be led through someone's token by a better price.
- **Prices of listed tokens come only from pools of listed tokens.** A listed token without its own tUSD pool could otherwise take a price that someone invented.
- **The creator's share counts one wallet**, and the page says so. A creator can move tokens to another wallet to look smaller.
- **Imported tokens are kept on one device**, and checked against the name rules each time they are read.

The name check compares look-alike characters, such as `0` with `O` and `D`. It covers common coins, not every coin, and it can refuse an innocent name.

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
| Two tokens can have the same name, or copy a coin that our list does not know | Low | The app always shows the address |
| A creator can hide their share in other wallets | Expected | The app says that it counts one wallet |
| The rule "tUSD and QMS only" is not enforced on chain | Low | The app. Anyone can open other pools directly in the live factory |
| Anyone can create many tokens | Low | The app has no public list |
| A bug cannot be paused or fixed in place | Low | Stop using the contract and deploy a corrected one |
| The code does not stop someone from deploying it on another network | Low | Our deployment tools refuse mainnet |
| A mistake in a name or supply is permanent | Low | A preview before signing |
| The review was made by the same author as the code | Real | An independent audit |

## Not done

- No deployment, and no test with a real wallet.
- No test of the pages with a real wallet or on a real phone. They were tested in a phone-size browser with a simulated wallet, on a local copy of the network.
- No check that QMSScan recognises the source of later tokens after one is verified.
- No independent audit.

Repeat the tests with `forge test --match-path "test/TokenCreator*.sol"` in `contracts/`, and `npm test`.
