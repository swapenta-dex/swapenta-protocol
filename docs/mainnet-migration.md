# Moving to QMS Mainnet

Mainnet is disabled. Its settings are empty because no official values were found as of 2026-12-29. Work continues on testnet only.

## What changes and what does not

| Part | On mainnet |
|---|---|
| Contract source | Same audited source. **New contracts are deployed**; testnet contracts, pools, balances and LP tokens do not move |
| `config/networks/mainnet.json` | Filled in from the official QMS documentation |
| `deployments/mainnet.json` | Written by `record-deploy` after on-chain verification |
| Deploy tooling | Same code for both networks |
| Web app | Same app. It must take chains and addresses only from `appNetworks()` in `lib/networks.mjs`, never from constants |
| Wallets | Same addresses can be used, but a new mainnet-only wallet or multisig is advised for the treasury |

## Locks

`deploy()` and `prepare-deploy` refuse mainnet until every point holds:

1. `enabled` is true and all settings are complete, with a link to their official source.
2. The chain ID differs from testnet and no address points to a testnet.
3. A published audit report is recorded, and its code hash equals the current build. Any change to a contract locks mainnet again.
4. The owner has signed, in their own wallet, a text naming the chain ID, the treasury and the audited code.
5. The wallet is on the expected chain, checked again before every transaction.

These locks stop mistakes and unapproved use of this tooling. They cannot stop someone who edits the tooling or deploys by other means.

## Steps, when mainnet officially launches

1. Read the official documentation again. Check the EVM version, block time, finality, gas limit and official wrapped token. Set `wrappedNative` if there is one.
2. Fill in `mainnet.json` and run `npm run check -- mainnet`.
3. Run the full test suite, then a fork test against mainnet state.
4. Get an independent audit, fix the findings, and record the auditor, report link and code hash.
5. Get legal advice for the places where the service will be offered.
6. Owner: run `npm run approval-text`, sign the text in the wallet, and save the signature in `mainnet-approval.json`.
7. Set `deployer` and `treasury` in `mainnet.json`, run `npm run prepare-deploy -- mainnet`, host `dist/deploy-mainnet` and deploy from it.
8. Run `npm run record-deploy -- mainnet <file>`, verify the source on the explorer, and test with small amounts before opening to users.

## Redeploying on testnet

If the testnet is reset, repeat `prepare-deploy`, the deploy page and `record-deploy` with `testnet`. The old record moves to `history`.
