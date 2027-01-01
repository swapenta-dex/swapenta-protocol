/**
 * Finality for a transaction, decided only from data the network's own RPC returns.
 *
 * Why a height is not enough: the `finalized` block tag gives the height of the last finalized
 * block, but the network may have finalized a *different* block at the transaction's own height
 * after a reorg. So finality is confirmed only when the block the network now holds at the
 * transaction's height still has the same hash as the receipt. See docs/finality.md.
 *
 * @param receipt   the transaction receipt: { blockNumber, blockHash, status }
 * @param finalNumber  height of the network's last finalized block (`finalized` tag), or null/undefined if unknown
 * @param block     the block the network now holds at receipt.blockNumber, or null if not fetched/unknown
 * @returns "final" | "moved" | "wait"
 *   - "final": the inclusion block is finalized and still canonical; the network will not roll it back.
 *   - "moved": a different block now sits at that height; the transaction must be re-checked (reorg).
 *   - "wait":  not yet finalized, or the data needed to decide is not available.
 */
export function finality(receipt, finalNumber, block) {
  if (finalNumber === undefined || finalNumber === null || finalNumber < receipt.blockNumber || !block) return "wait";
  return block.hash?.toLowerCase() === receipt.blockHash.toLowerCase() ? "final" : "moved";
}

/** Blocks from the transaction's inclusion height to the last finalized block, never negative; for progress. */
export function blocksToFinal(inclusion, finalNumber) {
  if (inclusion === undefined || inclusion === null || finalNumber === undefined || finalNumber === null) return null;
  const left = inclusion - finalNumber;
  return left > 0n ? left : 0n;
}
