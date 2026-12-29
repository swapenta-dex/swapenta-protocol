# Phase 3: testnet deployment (2026-12-29)

Deployed to QMS Testnet by the owner, signed in MetaMask on an iPhone. Unaudited, test funds only.

| Contract | Address | Block |
|---|---|---|
| SwapentaFactory | `0x562F233291FEd5990cf244e9a6187f761BeE8C88` | 248580 |
| WQMS | `0x9450eDe6d8b44133db530873928168421996fBCF` | 248592 |
| SwapentaRouter | `0x504bDa0c9B24dFEd85a464D0832d2b78bc95B044` | 248593 |

Treasury: `0x5036350AE737d6e6C2654397414E9694923CC666`. Total fees: about 0.0005 test QMS.

## Verified

- On-chain code matches this build, and the factory, router, WQMS and treasury are wired correctly (`record-deploy`).
- On a local fork, the deployed contracts created a pool, took native QMS liquidity, swapped 0.1 QMS and paid exactly 0.05% to the treasury.
- Source code of all three contracts is verified on QMSScan as a full match.

## Still open

- No pool exists and no real swap has been made on the live testnet.
- MetaMask flagged the new deploy page as possibly deceptive. This must be resolved for the public app: own domain, and a report to MetaMask if needed.
