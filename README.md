# Swapenta

[![Checks](https://github.com/swapenta-dex/swapenta-protocol/actions/workflows/ci.yml/badge.svg)](https://github.com/swapenta-dex/swapenta-protocol/actions/workflows/ci.yml)

A decentralized exchange on QMS Testnet that follows each trade until the network can no longer reverse it.

**Live app:** https://swapenta.com
**Updates:** https://x.com/Swapenta

> **Testnet only. Not independently audited.** Tokens here have no value, and the contracts must not be used with real funds. Swapenta is an independent project and is not affiliated with QMS Network. Read the [internal security review](SECURITY-REVIEW.md).

## What makes it different

- **Finality you can see.** QMS separates a block being executed from it being final. Swapenta shows both for every trade, instead of calling a trade done too early.
- **The cost before the signature.** Price impact, fee, route and the least you can receive appear before the wallet opens.
- **No admin pause on withdrawals.** Our contracts have no upgrade path and no admin function that can stop withdrawals. Issuers of outside tokens may still restrict or freeze their own tokens.
- **A fee split fixed in the contract.** 0.30% per pool: 0.25% to liquidity providers, 0.05% to the treasury.

## Features and their status

**Implemented:** the code is live on testnet. **Tested:** automated tests or a recorded test confirm it. **In progress:** work has started. **Planned:** no code exists yet.

| Feature | Status | Notes |
|---|---|---|
| Swaps, including routes through up to three pools | Implemented, Tested | Exact input and exact output |
| Slippage limit, price impact and fee preview | Implemented, Tested | 10% impact or more needs an extra confirmation |
| Pools, adding and removing liquidity, LP tokens | Implemented, Tested | |
| Treasury fee collection | Implemented, Tested | The destination is fixed by the contract |
| Backup reading when the RPC stops | Implemented, Tested | Balances, pools and quotes only. Never finality |
| Finality tracking | Implemented, Tested | Uses the network's `finalized` block |
| Portfolio, transaction history, analytics | Implemented, Tested | History depends on the QMSScan API |
| Market prices beside pool prices | Implemented, Tested | For reference only, from CoinGecko or Coinbase. Swaps use pool prices |
| MetaMask app on iPhone | Implemented, Tested | Used by the owner on the live network |
| Other browser wallets | Implemented, not tested | Discovered through EIP-6963. No other wallet has been tested yet |
| Perps | In progress | A practice screen with pretend money. It has no contracts |
| Testing by people outside the project | In progress | |
| Token Creator | Implemented, Tested | Fixed supply test tokens. See the [design](docs/token-creator.md) and its [tests](docs/testnet-tests-2026-12-31.md) |
| Pictures for created tokens | In progress | Built and [tested locally](docs/token-pictures.md). Its contract is not deployed |
| WalletConnect, Bridge, more networks | Planned | See the [roadmap](ROADMAP.md) |
| Mainnet | Not available | The tooling refuses it without an audit and a signed approval |

## Architecture

```mermaid
flowchart TB
    User([User]) --> App["Web app<br/>static site, no server"]
    User --> Wallet["Wallet<br/>holds the keys and signs"]
    App -- "asks for a signature" --> Wallet
    App -- "reads balances, pools and finality" --> RPC["QMS Testnet RPC"]
    App -- "reads history" --> Scan["QMSScan API"]
    App -. "reference prices only" .-> Prices["CoinGecko or Coinbase"]
    Wallet -- "sends signed transactions" --> RPC
    RPC --> Router

    subgraph QMS["QMS Testnet, chain ID 19480"]
        Router["SwapentaRouter<br/>limits, deadlines, routes"] --> Pools["SwapentaPair pools<br/>reserves and LP tokens"]
        Router --> WQMS["WQMS<br/>wrapped QMS"]
        Router -- "finds or creates pools" --> Factory["SwapentaFactory"]
        Factory -- "creates" --> Pools
        Pools -- "0.05% fee" --> Treasury["Treasury wallet"]
    end
```

There is no Swapenta server. The site is a set of static files, and the wallet alone holds the keys. More detail is in [docs/architecture.md](docs/architecture.md).

## Network

| Setting | Value |
|---|---|
| Network | QMS Testnet, the only supported network |
| Chain ID | 19480 |
| Currency | QMS |
| RPC | https://rpc.testnet.qms.finance |
| Backup, reading only | https://testnet.qmsscan.io/api/eth-rpc |
| Explorer | https://testnet.qmsscan.io |
| Faucet | https://faucet.testnet.qms.finance |

## Contracts

"Source on QMSScan" means the explorer shows verified source code. Every contract below was also compared with this repository, byte for byte apart from constructor values, on 31 December 2026. Repeat it with `npm run check-live`.

| Contract | Address | Source on QMSScan |
|---|---|---|
| SwapentaFactory | [`0x562F233291FEd5990cf244e9a6187f761BeE8C88`](https://testnet.qmsscan.io/address/0x562F233291FEd5990cf244e9a6187f761BeE8C88) | Verified |
| SwapentaRouter | [`0x504bDa0c9B24dFEd85a464D0832d2b78bc95B044`](https://testnet.qmsscan.io/address/0x504bDa0c9B24dFEd85a464D0832d2b78bc95B044) | Verified |
| WQMS | [`0x9450eDe6d8b44133db530873928168421996fBCF`](https://testnet.qmsscan.io/address/0x9450eDe6d8b44133db530873928168421996fBCF) | Verified |
| TestTokenKit | [`0xD79d548465882CB323d8916A9366aD5880968D72`](https://testnet.qmsscan.io/address/0xD79d548465882CB323d8916A9366aD5880968D72) | Verified |
| SwapentaTokenCreator | [`0xF18800B99794e85d45959f1D33e5e0F220C0F74D`](https://testnet.qmsscan.io/address/0xF18800B99794e85d45959f1D33e5e0F220C0F74D) | Not yet |

### Outside test tokens

Swapenta did not make these. They have no value, are not the real coins, and one wallet can mint any amount of them. Their pools are against QMS only. See [docs/new-tokens.md](docs/new-tokens.md).

| Token | Address |
|---|---|
| USDT | [`0x5D1386fC130143F92511bC2D18124D3E414ed429`](https://testnet.qmsscan.io/address/0x5D1386fC130143F92511bC2D18124D3E414ed429) |
| USDC | [`0xDd4D61DF875cc613E1372c78827a5F4C2741bf11`](https://testnet.qmsscan.io/address/0xDd4D61DF875cc613E1372c78827a5F4C2741bf11) |
| WETH | [`0x43D7c8434A5290a32C8725224870ad6f85132a31`](https://testnet.qmsscan.io/address/0x43D7c8434A5290a32C8725224870ad6f85132a31) |
| WBTC | [`0x5eBfE302200a5b22E182a5C0D10444Fe44b2A678`](https://testnet.qmsscan.io/address/0x5eBfE302200a5b22E182a5C0D10444Fe44b2A678) |

<details>
<summary>First Swapenta pools and test tokens</summary>

| Pool | Address | Source on QMSScan |
|---|---|---|
| QMS and tUSD | [`0x7542424E70413FC1570a36f3a37F75C5Bcb06950`](https://testnet.qmsscan.io/address/0x7542424E70413FC1570a36f3a37F75C5Bcb06950) | Not verified there yet |
| tUSDC and tUSD | [`0xf678BD17c730A881d5B76D4352AFC9620923e6A0`](https://testnet.qmsscan.io/address/0xf678BD17c730A881d5B76D4352AFC9620923e6A0) | Not verified there yet |
| tUSDT and tUSD | [`0xae40b62686cEfCaE75f381d8C981371a561C7bF1`](https://testnet.qmsscan.io/address/0xae40b62686cEfCaE75f381d8C981371a561C7bF1) | Not verified there yet |
| tBTC and tUSD | [`0x494FA277110Ca7226Ac4082DbD4c7d80C54F2C61`](https://testnet.qmsscan.io/address/0x494FA277110Ca7226Ac4082DbD4c7d80C54F2C61) | Not verified there yet |
| tETH and tUSD | [`0x405228A550510032EdD0993915b627f47797d4FE`](https://testnet.qmsscan.io/address/0x405228A550510032EdD0993915b627f47797d4FE) | Not verified there yet |

| Test token | Address | Source on QMSScan |
|---|---|---|
| tUSD | [`0xf27B542087336Bc8c5E25E1b1CC39b77347e0397`](https://testnet.qmsscan.io/address/0xf27B542087336Bc8c5E25E1b1CC39b77347e0397) | Verified |
| tUSDC | [`0xa41fa867f8d93eA298b1b6cC3241B0880666E0f1`](https://testnet.qmsscan.io/address/0xa41fa867f8d93eA298b1b6cC3241B0880666E0f1) | Verified |
| tUSDT | [`0x27ceFDFD653B5305159e8c9aF8C6462796372863`](https://testnet.qmsscan.io/address/0x27ceFDFD653B5305159e8c9aF8C6462796372863) | Verified |
| tBTC | [`0xeB953A37C4e5AB93E1E5c4ee30fdAB513826EC12`](https://testnet.qmsscan.io/address/0xeB953A37C4e5AB93E1E5c4ee30fdAB513826EC12) | Verified |
| tETH | [`0xeAc91730f8fc637B73491CD814CD86b9336e7018`](https://testnet.qmsscan.io/address/0xeAc91730f8fc637B73491CD814CD86b9336e7018) | Verified |

The test tokens are worthless and unrelated to the real coins.

</details>

## Use the app

1. Get free test QMS from the [faucet](https://faucet.testnet.qms.finance).
2. Open https://swapenta.com. On a phone, open it inside the MetaMask app's browser.
3. Connect, and approve adding QMS Testnet if the wallet asks.
4. Swap QMS for a test token, or take tUSD and old test tokens on the Tokens page.

Use a new wallet that holds nothing of value. Swapenta never asks for a recovery phrase or a private key.

## Run it yourself

You need Node.js 22.18 or later and [Foundry](https://getfoundry.sh) 1.7.1.

    git clone https://github.com/swapenta-dex/swapenta-protocol
    cd swapenta-protocol
    npm ci
    (cd contracts && npm ci && forge build)
    npm run generate
    npm run dev

The app then runs at http://localhost:3000 and uses the live testnet contracts.

| Command | What it does |
|---|---|
| `npm test` | Tests for pricing, network rules, deployment and the security scripts |
| `(cd contracts && forge test)` | Contract tests, including fuzzing, invariants and a testnet fork |
| `npm run build` | Builds the static site into `web/out` |
| `npm run check -- testnet` | Checks the live network, read-only |
| `npm run check-live` | Compares the live contracts with this code |
| `npm run scan` | Looks for secrets in the files and the history |

GitHub runs all of these on every push, with Slither and a check for vulnerable packages.

## Layout

    contracts/    Solidity contracts and Foundry tests
    web/          Next.js, Wagmi and Viem app, exported as static files
    lib/          pricing, network and perps rules shared by scripts and the app
    config/       network, token and perps settings
    deployments/  recorded contract addresses per network
    scripts/      command-line tools
    test/         tests for lib and scripts
    docs/         architecture, decisions, phase reports and studies

## More

[Changelog](CHANGELOG.md) · [Roadmap](ROADMAP.md) · [Security review](SECURITY-REVIEW.md) · [Decisions](docs/decisions.md) · [Going back to an earlier version](docs/deploying.md)

No private key or recovery phrase belongs in this repository. Deployments are signed from a wallet.

MIT licence. Token names and pictures belong to their owners and do not imply a partnership.
