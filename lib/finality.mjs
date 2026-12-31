/**
 * Whether a transaction can no longer be reversed: "final", "wait", or "moved" when its block was replaced.
 * `block` is the network's own block at the transaction's height. A height alone is not proof, because the network
 * may have finalized a different block there.
 */
export function finality(receipt, finalNumber, block) {
  if (finalNumber === undefined || finalNumber === null || finalNumber < receipt.blockNumber || !block) return "wait";
  return block.hash?.toLowerCase() === receipt.blockHash.toLowerCase() ? "final" : "moved";
}
