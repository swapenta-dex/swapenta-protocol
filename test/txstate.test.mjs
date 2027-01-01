import { test } from "node:test";
import assert from "node:assert/strict";
import { BaseError, HttpRequestError, TimeoutError, ContractFunctionRevertedError, UserRejectedRequestError } from "viem";
import { REJECTED, receiptRejected, historyState, isStale, needsSwitch, isOutage, blockSnapshot } from "../lib/txstate.mjs";

// Scenario 2 — reverted transactions: a mined receipt that did not succeed is a failure.
test("a reverted receipt is treated as failed, a successful one is not", () => {
  assert.equal(receiptRejected({ status: "reverted" }), true);
  assert.equal(receiptRejected({ status: "success" }), false);
  assert.match(REJECTED, /not moved/); // the message tells the user their tokens are safe
});

// Scenario 3 — page refresh while pending: history is rebuilt from fresh receipts.
test("history label: missing receipt stays waiting, reorged-out tx never shows final", () => {
  // after refresh, a tx not yet included (or whose block was reorged out -> receipt null -> Infinity) is "waiting", not "final"
  assert.equal(historyState({ failed: false, block: Infinity, final: 9999 }), "waiting");
  // included but not yet finalized
  assert.equal(historyState({ failed: false, block: 100, final: 97 }), "executed");
  // included and finalized
  assert.equal(historyState({ failed: false, block: 100, final: 100 }), "final");
  assert.equal(historyState({ failed: false, block: 100, final: 130 }), "final");
  // a failed tx is failed regardless of heights
  assert.equal(historyState({ failed: true, block: 100, final: 130 }), "failed");
});

// Scenario 6 — duplicate polling / stale UI: an older run's updates are dropped.
test("a run is stale once a newer run id exists", () => {
  assert.equal(isStale(1, 1), false); // current run may update
  assert.equal(isStale(1, 2), true); // an older run must not update after reset/restart
  assert.equal(isStale(3, 2), true); // any mismatch is stale
});

// Scenario 4 — network switching / chain mismatch: switch only when the connection is elsewhere.
test("a switch is needed only when the wallet is on another chain", () => {
  assert.equal(needsSwitch(1, 19480), true); // wallet on mainnet, app wants QMS -> switch
  assert.equal(needsSwitch(19480, 19480), false); // already correct -> no switch
  assert.equal(needsSwitch(undefined, 19480), true); // unknown chain -> switch
});

// Scenarios 1 & 5 — RPC disconnection and recovery: outages are retried, not surfaced as failures.
test("HTTP and timeout errors are outages; wallet and contract errors are not", () => {
  assert.equal(isOutage(new HttpRequestError({ url: "https://rpc.testnet.qms.finance" })), true);
  assert.equal(isOutage(new TimeoutError({ body: {}, url: "x" })), true);
  // an outage wrapped deeper in a BaseError is still found by walk()
  const wrapped = new BaseError("outer"); wrapped.walk = (fn) => fn(new HttpRequestError({ url: "x" })) ? new HttpRequestError({ url: "x" }) : null;
  assert.equal(isOutage(wrapped), true);
  // not outages -> these surface to the user, never retried as if the network blinked
  assert.equal(isOutage(new UserRejectedRequestError(new Error("user"))), false);
  assert.equal(isOutage(new ContractFunctionRevertedError({ abi: [], functionName: "swap", message: "revert" })), false);
  assert.equal(isOutage(new Error("plain")), false);
  assert.equal(isOutage(null), false);
});

// Regression — the finalized block must never be shown above the latest block, and both
// come from one round. (A panel once showed Final #278,010 above Latest #278,005 because
// `latest` was read with eth_blockNumber, which a backup RPC on another chain could answer,
// while `final` came from the primary. Both are now read with getBlock from the same RPC.)
test("block snapshot: finalized is never displayed above latest", () => {
  // normal: latest ahead of finalized
  assert.deepEqual(blockSnapshot(278_005n, 277_999n, 277_990n), { latest: 278005, final: 277999, blocksLeft: 0 });
  // inclusion above finalized -> blocks still to go
  assert.deepEqual(blockSnapshot(278_005n, 277_999n, 278_002n), { latest: 278005, final: 277999, blocksLeft: 3 });
  // the impossible case (final > tip from skew or a stale tip): latest is clamped up, never below final
  const s = blockSnapshot(278_005n, 278_010n, 278_004n);
  assert.ok(s.final <= s.latest, "final must not exceed latest");
  assert.deepEqual(s, { latest: 278010, final: 278010, blocksLeft: 0 });
  // a failed round (either height missing) yields null, so the UI keeps its last consistent pair
  assert.equal(blockSnapshot(null, 277_999n, 277_990n), null);
  assert.equal(blockSnapshot(278_005n, null, 277_990n), null);
});
