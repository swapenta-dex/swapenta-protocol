# Roadmap

What exists today is in the [README](README.md#features-and-their-status). Everything on this page is **Planned** unless marked otherwise. Planned means no code exists yet and nothing here is a promise. Each step is built, tested, documented and approved by the owner before the next one starts.

## Now

| Step | Status |
|---|---|
| Security checks on every push, changelog and rollback instructions | Implemented |
| Testing by people outside the project | In progress |

## 90-day plan, from January 2027

Dates move if an audit, an oracle or a network reset requires it.

### Days 1 to 30: other people's hands

- Invite at least 25 testers from outside the project and record what stops them.
- Fix the ten most common problems. Publish the list.
- Show QMS's own finality more clearly: how long each trade took to become final.
- Target: 100 swaps by at least 25 wallets that are not ours. The first two took part in the curve test on 31 December 2026.

### Days 31 to 60: harder to break

- Publish a threat model and an audit package: scope, invariants, known risks.
- Contracts reviewed by someone who did not write them. Fix and redeploy if needed.
- Monitoring that compares pool balances with the contracts' own accounts and reports any difference.
- Target: no open high or medium findings from the review.

### Days 61 to 90: ready to decide

- Request quotes for an independent audit and choose one.
- Agree with the QMS team which wrapped token and stable assets are official.
- Perps: only if an oracle is confirmed on QMS, a testnet pilot with test tokens at 5x to 10x. Otherwise it stays a practice screen.
- Target: a written go or no-go for mainnet, based on the audit.

## Planned expansion

These follow in this order. They have no dates, and none may delay the plan above.

### 1. Network registry — Implemented, Tested

Settings for each network in one place, with a backup for reading. The app is still built for one network at a time, and QMS Testnet is the only one supported.

### 2. Wider EVM wallet support — In Progress

- Candidates: MetaMask, Rabby, Coinbase Wallet, Trust Wallet, OKX Wallet, Rainbow, Zerion, and phone wallets through WalletConnect.
- Implemented: discovery of installed wallets, links that open the site inside four wallet apps, and help when a wallet is on another network.
- Planned: WalletConnect. It needs an account, a package with its own license terms, and the owner's approval.
- Discovery of installed wallets uses EIP-6963. Only the MetaMask app on iPhone has been tested.
- A compatibility report will name the device, date and result for each wallet. A wallet is listed as supported only after a real test.

### 3. Token Creator — Implemented, Tested

Anyone can create a test token on QMS Testnet and open a pool for it. The supply is fixed, with no owner, no later minting, no transfer tax and no pause. It is a separate contract, and the earlier contracts did not change. See the [design](docs/token-creator.md) and the [tests on testnet](docs/testnet-tests-2026-12-31.md).

- Every created token is marked as made by a user. Swapenta does not review them.
- A small [picture](docs/token-pictures.md) chosen by the token's creator — Implemented, Tested.

### Bonding curve — Implemented, Tested

New tokens start on a [bonding curve](docs/bonding-curve.md). Their creators receive none, and at the goal a token moves to a pool whose liquidity is locked. It was [tested on the live network](docs/testnet-tests-2026-12-31.md#bonding-curve) with three people on 31 December 2026.

Planned next:

- Testing with more people, and a list of what stops them.
- Verified source on QMSScan for the pools and for tokens made on the curve.
- An independent QMS price, if a provider offers one. The price used today is made up, and mainnet cannot start without a real one.

### 4. Testnet bridge between Sepolia and QMS — Planned

- Test assets only.
- It would depend on a group of validators, so it would **not** be trustless, and the app would say so.
- It needs servers that are always on, independent validators, transfer limits and an emergency stop for new transfers. It starts only when those exist.

### 5. More EVM networks — Planned

Ethereum, BNB Chain, Arbitrum, Base and Polygon are possibilities. None is supported today, and a network is named as supported only after its integration has been tested.

### 6. Toward a complete DeFi platform — Planned

These have no dates, and none may delay the 90-day plan. The app lists them on its [About page](https://swapenta.com/about).

| Part | Needs first |
|---|---|
| Limit orders and recurring buys | New contracts, and someone to carry out the orders. They must not be able to take more than the order allows |
| Charts for every pool | Only work on the app |
| Best route across exchanges on QMS | Public contracts and terms of the other exchanges |
| Pool rewards, paid by a project from its own tokens | New contracts and a review by someone who did not write them |
| Stable pools | A new pool type, and stable assets agreed with the QMS team |
| Liquidity locks and team vesting | New contracts and the same review |
| Lending and borrowing | An independent price source, liquidations and an audit. Connecting to a lending app already on QMS comes before building one |
| Post-quantum signatures for users | Support from QMS and from wallets |

## Not promised

No mainnet launch, no project token and no reward are promised.
