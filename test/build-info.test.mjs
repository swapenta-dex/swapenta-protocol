import { test } from "node:test";
import assert from "node:assert/strict";
import { keccak256, toBytes } from "viem";
import { CREATED, currentBuild, DEPLOYED, differences, fingerprint, immutables, sourceHash } from "../scripts/build-info.mjs";
import { readJson } from "../scripts/project.mjs";

const artifact = (name) => readJson(`contracts/out/${name}.sol/${name}.json`);
const text = toBytes("contract A {}");
const sample = () => ({
  metadata: {
    compiler: { version: "0.8.30" },
    settings: { compilationTarget: { "src/A.sol": "A" }, evmVersion: "prague", optimizer: { enabled: true, runs: 200 }, metadata: {}, remappings: [], libraries: {} },
    sources: { "src/A.sol": { keccak256: keccak256(text) } },
  },
  bytecode: { object: "0x6001", linkReferences: {} },
  deployedBytecode: { object: "0x6002", linkReferences: {}, immutableReferences: {} },
});

test("the recorded build is the one this repository produces", async () => {
  const { contracts } = await readJson("deployments/build-info/testnet.json");
  assert.deepEqual(differences(contracts, await currentBuild()), []);
});

test("every contract with a recorded address has a fingerprint", async () => {
  const { current } = await readJson("deployments/testnet.json");
  for (const name of Object.keys(current.contracts)) assert.ok(DEPLOYED.includes(name), name);
  const { contracts } = await readJson("deployments/build-info/testnet.json");
  assert.deepEqual(Object.keys(contracts).sort(), [...DEPLOYED, ...Object.keys(CREATED)].sort());
});

test("one changed character in a hash, a setting or a position is a mismatch", async () => {
  const built = await currentBuild();
  const change = (edit) => {
    const copy = structuredClone(built);
    edit(copy);
    return differences(copy, built);
  };
  assert.deepEqual(change((c) => (c.WQMS.runtimeBytecodeHash = c.WQMS.runtimeBytecodeHash.replace(/.$/, (x) => (x === "0" ? "1" : "0")))), ["WQMS.runtimeBytecodeHash"]);
  assert.deepEqual(change((c) => (c.SwapentaCurve.compiler.optimizer.runs = 201)), ["SwapentaCurve.compiler"]);
  assert.deepEqual(change((c) => (c.SwapentaRouter.immutables[0][0].start += 1)), ["SwapentaRouter.immutables"]);
  assert.deepEqual(change((c) => delete c.SwapentaPair), ["SwapentaPair is not in the record"]);
  assert.deepEqual(change((c) => (c.Extra = {})), ["Extra is not in the build"]);
});

test("a source file that changed after the build is refused", async () => {
  await assert.rejects(fingerprint("A", sample(), async () => toBytes("contract A { }")), /changed after the build/);
  assert.equal((await fingerprint("A", sample(), async () => text)).creationBytecodeHash, keccak256("0x6001"));
});

test("a linked library or the wrong build file is refused", async () => {
  const linked = sample();
  linked.deployedBytecode.linkReferences = { "src/L.sol": { L: [{ start: 1, length: 20 }] } };
  await assert.rejects(fingerprint("A", linked, async () => text), /linked library/);
  await assert.rejects(fingerprint("B", sample(), async () => text), /describes A/);
});

test("the source hash covers names and contents, not their order", () => {
  const a = { keccak256: "0x01" }, b = { keccak256: "0x02" };
  assert.equal(sourceHash({ "a.sol": a, "b.sol": b }), sourceHash({ "b.sol": b, "a.sol": a }));
  assert.notEqual(sourceHash({ "a.sol": a, "b.sol": b }), sourceHash({ "a.sol": b, "b.sol": a }));
  assert.notEqual(sourceHash({ "a.sol": a }), sourceHash({ "c.sol": a }));
});

test("constructor values are zero in the build at every recorded place", async () => {
  for (const name of DEPLOYED) {
    const { deployedBytecode } = await artifact(name);
    const code = Buffer.from(deployedBytecode.object.slice(2), "hex");
    for (const { start, length } of immutables(deployedBytecode).flat()) assert.ok(code.subarray(start, start + length).every((x) => x === 0), name);
  }
});
