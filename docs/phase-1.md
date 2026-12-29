# Phase 1: findings (2026-12-29)

| Item | Result | How it was checked |
|---|---|---|
| Chain ID | 19480 (0x4c18) | Official docs, faucet page, Chainlist |
| RPC | https://rpc.testnet.qms.finance | Docs; Chainlist read block 247979 from it |
| Service status | All operational at the time of the check | Official status page |
| Block gas limit | 36,000,000 | Explorer and Chainlist |
| Contract deployment | Supported; 9,055 new contracts in 24 hours | Explorer API |
| Source verification | Blockscout, no API key | Docs |
| Faucet | 10 QMS per request, 4 requests per 24 hours | Faucet page |
| Multicall3, CREATE2 deployer, Permit2 | Present on chain | Docs and explorer |

## Environment test results

- `scripts/check-network.mjs` against the live RPC: 8 of 8 checks pass (block 248209).
- Foundry 1.7.1 and OpenZeppelin 5.6.1 install; Solc 0.8.30 compiles for `prague`.
- A probe contract passed a 1,000-run fuzz test and a test on a local fork of QMS Testnet. It was removed once the real suite covered both.

## Not tested yet

- Claiming from the faucet and broadcasting a real deployment. Both need the owner's wallet (phase 3).
- The GitHub Actions workflow, until the repository exists.

## Constraints that shape the design

- `block.prevrandao` is zero: never use it for randomness.
- The 10-second block time is an average: default swap deadline is 20 minutes.
- The app uses the `finalized` tag to separate "executed" from "final".
- Add a 20% margin to gas estimates, as the docs suggest.
- The public RPC is rate limited: analytics need indexing, not repeated direct reads.

## Risks

- Block production stopped several times on 24 and 25 December, about 15 hours in total.
- The terms allow the testnet to be reset at any time, and it was reset for Testnet 2 in December: deployment must be repeatable.
- The terms bar using the QMS name or logo without written consent, and bar using their services or site content to build a competing product. No explicit ban on DEX apps was found, and the Builder Program welcomes DeFi. Written confirmation from the team is advisable.
- Another DEX (QWAP) is live on the network: Swapenta needs a clear reason to exist.

## Sources

- https://docs.qms.finance/for-developers/network-and-rpc/
- https://docs.qms.finance/for-developers/evm-compatibility/
- https://docs.qms.finance/for-developers/deploy-a-smart-contract/
- https://docs.qms.finance/for-developers/tools-and-wallets/
- https://docs.qms.finance/terms-of-use/
- https://qms.finance/builders-program
- https://status.testnet.qms.finance
