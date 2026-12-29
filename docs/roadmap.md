# 90-day plan

Draft, from January 2027. Dates move if an audit, an oracle or a network reset requires it.

## Days 1 to 30: other people's hands

- Invite at least 25 testers from outside the project and record what stops them.
- Fix the ten most common problems. Publish the list.
- Show QMS's own finality more clearly: how long each trade took to become final.
- Target: 100 swaps by at least 25 wallets that are not ours.

## Days 31 to 60: harder to break

- Publish a threat model and an audit package: scope, invariants, known risks.
- Contracts reviewed by someone who did not write them. Fix and redeploy if needed.
- Monitoring that compares pool balances with the contracts' own accounts and reports any difference.
- Target: no open high or medium findings from the review.

## Days 61 to 90: ready to decide

- Request quotes for an independent audit and choose one.
- Agree with the QMS team which wrapped token and stable assets are official.
- Perps: only if an oracle is confirmed on QMS, a testnet pilot with test tokens at 5x to 10x. Otherwise it stays a practice screen.
- Target: a written go or no-go for mainnet, based on the audit.

No mainnet launch and no project token are promised in this period.
