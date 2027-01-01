import { test } from "node:test";
import assert from "node:assert/strict";
import { finality, blocksToFinal } from "../lib/finality.mjs";
import { BACKUP_METHODS } from "../lib/networks.mjs";

const receipt = { blockNumber: 100n, blockHash: "0xAB", status: "success" };

test("final needs the finalized height to reach the block AND the same hash", () => {
  // height reached and hash matches -> final
  assert.equal(finality(receipt, 100n, { hash: "0xab" }), "final");
  assert.equal(finality(receipt, 101n, { hash: "0xab" }), "final");
});

test("latest can run ahead while the finalized height stays behind -> still waiting", () => {
  // network tip is far ahead, but finalized height has not reached the block yet
  assert.equal(finality(receipt, 99n, { hash: "0xab" }), "wait");
});

test("a replaced block at the same height is a reorg -> moved", () => {
  assert.equal(finality(receipt, 101n, { hash: "0xCD" }), "moved");
});

test("missing or unknown network data never reports final", () => {
  assert.equal(finality(receipt, undefined, { hash: "0xab" }), "wait");
  assert.equal(finality(receipt, null, { hash: "0xab" }), "wait");
  assert.equal(finality(receipt, 101n, null), "wait"); // block not fetched (e.g. RPC failed)
  assert.equal(finality(receipt, 101n, { hash: undefined }), "moved"); // block with no hash cannot confirm the match
});

test("hash comparison ignores case", () => {
  assert.equal(finality({ blockNumber: 5n, blockHash: "0xAbCd" }, 5n, { hash: "0xabcd" }), "final");
});

test("blocksToFinal counts from inclusion down to the finalized height, never negative", () => {
  assert.equal(blocksToFinal(100n, 97n), 3n); // three blocks still to finalize below ours
  assert.equal(blocksToFinal(100n, 100n), 0n); // ours is finalized
  assert.equal(blocksToFinal(100n, 105n), 0n); // finalized past ours, clamp at 0
  assert.equal(blocksToFinal(undefined, 100n), null);
  assert.equal(blocksToFinal(100n, null), null);
});

test("the backup RPC can never answer a block or finality question", () => {
  assert.equal(BACKUP_METHODS.some((m) => m.startsWith("eth_getBlock") && m !== "eth_getBlockByHash"), false);
  assert.equal(BACKUP_METHODS.includes("eth_getBlockByNumber"), false);
});
