/**
 * Pure transaction-state helpers, shared so they can be unit-tested without a browser or wallet.
 * None of these decide finality — that stays in finality.mjs. These cover the states and guards
 * around it: receipt outcome, history labelling, the stale-run guard, chain-switch need, and
 * the outage classification that keeps a temporary RPC failure from looking like a real failure.
 */
import { BaseError, HttpRequestError, TimeoutError } from "viem";
import { blocksToFinal } from "./finality.mjs";

/** Message shown when a transaction was mined but reverted. */
export const REJECTED = "The network rejected this transaction. Your tokens were not moved.";

/** A mined receipt that did not succeed. Its transaction reverted; tokens were not moved. */
export const receiptRejected = (receipt) => receipt.status !== "success";

/**
 * Label for a past transaction in the history list.
 * `block` is the inclusion height, or Infinity when no canonical receipt was found
 * (not yet included, or its block was reorganized out). `final` is the finalized height.
 */
export function historyState({ failed, block, final }) {
  if (failed) return "failed";
  if (block === Infinity) return "waiting";
  return block <= final ? "final" : "executed";
}

/** A run is stale once a newer run has started or the panel was reset; its updates must be dropped. */
export const isStale = (runId, currentId) => runId !== currentId;

/** The wallet must switch networks before sending when its connection is on another chain. */
export const needsSwitch = (connectionChainId, wantedChainId) => connectionChainId !== wantedChainId;

/**
 * The network could not be reached (HTTP or timeout), as opposed to a wallet rejection or a
 * contract revert. An outage is retried through and never shown as a failed transaction.
 */
export const isOutage = (error) => error instanceof BaseError && Boolean(error.walk((e) => e instanceof HttpRequestError || e instanceof TimeoutError));


/**
 * One consistent block snapshot for the panel, from a single poll round.
 * Both heights must come from the network's own RPC (never a backup, which could be another chain):
 * the caller reads them with getBlock, whose eth_getBlockByNumber is barred from backups.
 * Returns null if either height is missing, so a failed round keeps the last good pair instead of
 * mixing rounds. The finalized height can never exceed the latest, so latest is clamped up to it as
 * a guard against any residual cross-call timing skew.
 */
export function blockSnapshot(tipNumber, finalNumber, inclusion) {
  if (tipNumber === undefined || tipNumber === null || finalNumber === undefined || finalNumber === null) return null;
  const latest = tipNumber > finalNumber ? tipNumber : finalNumber;
  const left = blocksToFinal(inclusion, finalNumber);
  return { latest: Number(latest), final: Number(finalNumber), blocksLeft: left === null ? undefined : Number(left) };
}
