import { test } from "node:test";
import assert from "node:assert/strict";
import { getContractAddress, keccak256, pad, toHex, concat } from "viem";
import { findAddress, hasEnding, search, searchData } from "../lib/ending.mjs";

const input = { contract: "0xF18800B99794e85d45959f1D33e5e0F220C0F74D", creator: "0xd8b41919BF354193AB6FFD39f5fFc327510d308A", initCodeHash: keccak256("0x1234") };
const expected = (nonce) => getContractAddress({ opcode: "CREATE2", from: input.contract, bytecodeHash: input.initCodeHash, salt: concat([input.creator, pad(toHex(nonce), { size: 12 })]) });

test("finds an address that ends in 5555, and viem agrees with it", async () => {
  for (const seed of [1, 2]) {
    let breaks = 0;
    const found = await findAddress(input, { random: (n) => new Uint8Array(n).fill(seed), rest: async () => void breaks++ });
    assert.equal(hasEnding(found.address), true);
    assert.equal(found.address, expected(found.nonce));
    assert.ok(breaks > 0 || found.nonce);
  }
});

test("counts up through every byte of the nonce", () => {
  const data = searchData(input);
  data.set([0, 0, 0, 0, 0, 0, 0, 0, 0, 0xff, 0xff, 0xff], 41);
  search(data, 1);
  assert.deepEqual([...data.slice(41, 53)], [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]);
  search(data, 256);
  assert.deepEqual([...data.slice(50, 53)], [0, 1, 0]);
  assert.equal(toHex(data.slice(21, 41)).toLowerCase(), input.creator.toLowerCase()); // never spills into the creator
});

test("stops when the page no longer needs it", async () => {
  const stop = new AbortController();
  await assert.rejects(findAddress(input, { random: (n) => new Uint8Array(n), rest: async () => stop.abort(new Error("left")), signal: stop.signal, step: 1 }), /left/);
});
