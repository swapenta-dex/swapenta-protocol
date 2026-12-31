import { test } from "node:test";
import assert from "node:assert/strict";
import { finality } from "../lib/finality.mjs";
import { BACKUP_METHODS } from "../lib/networks.mjs";

const receipt = { blockNumber: 100n, blockHash: "0xAB" };
test("final needs the network's finalized height and the same block", () => {
  assert.equal(finality(receipt, 100n, { hash: "0xab" }), "final");
  assert.equal(finality(receipt, 101n, { hash: "0xab" }), "final");
  assert.equal(finality(receipt, 99n, { hash: "0xab" }), "wait");
  assert.equal(finality(receipt, undefined, { hash: "0xab" }), "wait");
  assert.equal(finality(receipt, 101n, null), "wait");
  assert.equal(finality(receipt, 101n, { hash: "0xcd" }), "moved");
});
test("the backup can never answer either question", () => assert.equal(BACKUP_METHODS.some((m) => m.startsWith("eth_getBlock")), false));
