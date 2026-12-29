# Swapenta

A decentralized exchange on QMS Testnet that follows each trade until the network can no longer reverse it.

**App:** https://swapenta.com

> Independent project, not affiliated with QMS Network. Not independently audited. Testnet only: tokens here have no value. See the [internal security review](SECURITY-REVIEW.md).

## What makes it different

- **Finality you can see.** QMS separates a block being executed from it being final. Swapenta shows both for every trade, instead of calling a trade done too early.
- **The cost before the signature.** Price impact, fee, route and the least you can receive appear before the wallet opens.
- **No admin pause on withdrawals.** Our contracts have no upgrade path and no admin function that can stop withdrawals. Issuers of outside tokens may still restrict or freeze their own tokens.
- **A fee split fixed in the contract.** 0.30% per pool: 0.25% to liquidity providers, 0.05% to the treasury.

## Live contracts, chain ID 19480

| Contract | Address |
|---|---|
| SwapentaFactory | [`0x562F233291FEd5990cf244e9a6187f761BeE8C88`](https://testnet.qmsscan.io/address/0x562F233291FEd5990cf244e9a6187f761BeE8C88) |
| SwapentaRouter | [`0x504bDa0c9B24dFEd85a464D0832d2b78bc95B044`](https://testnet.qmsscan.io/address/0x504bDa0c9B24dFEd85a464D0832d2b78bc95B044) |
| WQMS | [`0x9450eDe6d8b44133db530873928168421996fBCF`](https://testnet.qmsscan.io/address/0x9450eDe6d8b44133db530873928168421996fBCF) |

Source is verified on QMSScan. The full list is in `deployments/` and `config/tokens/`.

## Status

| Part | State |
|---|---|
| Swap, liquidity, LP tokens, treasury fee | Live on testnet, used by the owner. Wider testing comes next. |
| Portfolio, history, analytics | Live, read from the chain and QMSScan |
| Perps | Practice screen only: CoinGecko prices, pretend money, no contracts. See `docs/perps.md`. |
| Mainnet | Locked in code until there is an audit and a signed approval |

The plan for the next 90 days is in `docs/roadmap.md`.

## Checks

62 contract tests, including fuzzing, invariants, attack attempts and a testnet fork, plus 44 tests for the shared code.

    npm ci && (cd contracts && npm ci && forge build)
    npm test                        # shared rules, and deployment on a local node
    npm run check -- testnet        # live network, read-only
    (cd contracts && forge test)    # contract suite
    npm run dev                     # web app on localhost
    npm run build                   # static site in web/out

## Layout

    contracts/    Solidity contracts and Foundry tests
    web/          Next.js, Wagmi and Viem app, exported as static files
    lib/          pricing, network and perps rules shared by scripts and the app
    config/       network, token and perps settings
    deployments/  recorded contract addresses per network
    scripts/      command-line tools
    test/         tests for lib and scripts
    docs/         decisions, phase reports and studies

No private key or recovery phrase belongs in this repository. Deployments are signed from a wallet.

MIT licence.
