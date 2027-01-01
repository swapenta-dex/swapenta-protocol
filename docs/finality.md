# Finality tracking

How Swapenta decides, and shows, when a transaction is final on QMS Testnet.

## Inclusion is not finality

Two different things:

- **Inclusion** — the transaction is in a block. The block could still be replaced by a reorganization, so inclusion alone does not mean the transaction is final.
- **Finality** — QMS has marked the block final. [QMS's docs](https://docs.qms.finance) state that once a block is finalized, it and all of its ancestors will not be rolled back, even by an attacker who later gains more mining power. On testnet the finalizer set that provides this is permissioned — run by QMS Network — so the guarantee is only as strong as that set until open staking ships. The finality layer signs with a hybrid signature that combines ML-DSA-44 (a NIST post-quantum algorithm) with Ed25519.

Swapenta follows every transaction past inclusion, all the way to finality.

## Where the numbers come from

All three values are read from the network's own RPC (`https://rpc.testnet.qms.finance`). They are never taken from a backup RPC: `lib/networks.mjs` restricts backups to `BACKUP_METHODS`, which excludes every block and finality call, so block and finality reads can only be answered by the network itself.

- **Latest block** — `eth_blockNumber`.
- **Final block** — `getBlock({ blockTag: "finalized" })`. On QMS the `finalized` tag returns the height of the last finalized block.
- **Inclusion block** — `receipt.blockNumber` from the transaction's own receipt.

## How finality is decided

`lib/finality.mjs` holds the single decision function, used by the live tracker. A height alone is not trusted:

```
finality(receipt, finalNumber, block):
  if finalNumber is unknown, or below the receipt's block, or the block was not fetched -> "wait"
  else if the block now at the receipt's height has the same hash as the receipt -> "final"
  else -> "moved"
```

The hash check matters because the `finalized` height could have been reached on a **different** block after a reorganization. Comparing the hash of the block the network now holds at the receipt's height against the receipt's own `blockHash` is what separates a genuinely final transaction ("final") from one whose block was replaced ("moved"). This is verified against live QMS Testnet data, not only mocks — see the test evidence below.

## Lifecycle

The transaction panel (`web/src/components/TxPanel.tsx`) shows five stages, driven by `lib/tx.ts`:

`Quoted → Approved → Signed → Executed → Final`

- **Executed** is reached when the receipt arrives with `status: "success"`. A `status: "reverted"` receipt ends the flow as a failure instead.
- After Executed, the tracker polls every 3 seconds. Each round it refreshes the latest block, the final block, and the count of blocks still to finalize, and runs `finality()`.
- **Final** is shown only when `finality()` returns `"final"`.
- If `finality()` returns `"moved"` (the block was replaced), the tracker steps back, re-confirms the receipt at its new block, and resumes — it does not leave a stale "Final".

While waiting, the panel shows the inclusion, latest and final block numbers, and how many blocks remain, read from the network rather than estimated. No fixed confirmation count or elapsed-time threshold is ever used to declare finality.

## Errors and recovery

- **RPC outage during the wait** — block reads are wrapped so a failed read yields `null`, which `finality()` treats as `"wait"`. A temporary outage never flips a transaction to final or failed; the next successful round decides.
- **Receipt wait** — `confirm()` keeps waiting through outages for up to 10 minutes, since the transaction is already broadcast and must not be abandoned early.
- **Page refresh** — the live panel's state is in memory and is lost on reload. The transaction itself is saved to `localStorage` (`lib/recent.ts`) and recovered by the history list (`useHistory`), which re-fetches fresh receipts from the network; a receipt that is no longer canonical returns `null` and shows as still pending rather than final.

## Known limitations

- On QMS **Testnet**, the finalizer set is permissioned — run by QMS Network or entities accountable to it, without staking. The "final" guarantee is only as strong as that set until open staking ships. The About page states this to users.
- After a page refresh, the detailed block-by-block panel does not resume; only the coarse history state (waiting / executed / final / failed) is restored.
- History finality uses `inclusion ≤ final block` on freshly fetched receipts. This is safe because the data source only returns canonical receipts, but it does not itself re-check the block hash the way the live tracker does.
