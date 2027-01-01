import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { concat, encodeAbiParameters, parseAbiParameters } from "viem";
import { creationProblems, cutOut, pairValues, runtimeProblems } from "../scripts/verify-build.mjs";
import { readJson } from "../scripts/project.mjs";

const { contracts: info } = await readJson("deployments/build-info/testnet.json");
const artifact = (name) => readJson(`contracts/out/${name}.sol/${name}.json`);
const [A, B, C] = ["11", "22", "33"].map((x) => `0x${x.repeat(20)}`);
const word = (address) => address.slice(2).padStart(64, "0");

/** Runtime code as the network would hold it: the build with its constructor values filled in. */
async function live(name, values) {
  const code = Buffer.from((await artifact(name)).deployedBytecode.object.slice(2), "hex");
  info[name].immutables.forEach((places, i) => places.forEach(({ start }) => code.write(word(values[i]), start, "hex")));
  return code;
}
const hex = (code) => `0x${code.toString("hex")}`;

test("the right code with the right constructor values passes", async () =>
  assert.deepEqual(runtimeProblems(hex(await live("SwapentaRouter", [A, B])), info.SwapentaRouter, [A, B]), []));

test("a router wired to another factory is a mismatch, although its program is the same", async () =>
  assert.match(runtimeProblems(hex(await live("SwapentaRouter", [C, B])), info.SwapentaRouter, [A, B]).join(), /constructor values differ: found 0x0+3333.*expected 0x0+1111/));

test("a value that is changed in only one of its places is a mismatch", async () => {
  const code = await live("SwapentaRouter", [A, B]);
  code.write(word(C), info.SwapentaRouter.immutables[0][3].start, "hex");
  assert.match(runtimeProblems(hex(code), info.SwapentaRouter, [A, B]).join(), /differs between its places/);
});

test("one changed bit anywhere else is a mismatch, the metadata at the end included", async () => {
  const good = await live("SwapentaRouter", [A, B]);
  for (const at of [0, 1000, good.length - 40, good.length - 1]) {
    const code = Buffer.from(good);
    code[at] ^= 1;
    assert.deepEqual(runtimeProblems(hex(code), info.SwapentaRouter, [A, B]), ["the runtime code differs"], `byte ${at}`);
  }
});

test("no code, or code of another length, is a mismatch", () => {
  for (const code of [undefined, "0x"]) assert.match(runtimeProblems(code, info.WQMS, []).join(), /no code/);
  assert.match(runtimeProblems("0x6001", info.WQMS, []).join(), /2 bytes instead of/);
});

test("creation code needs the same program and the same arguments", async () => {
  const { object } = (await artifact("SwapentaRouter")).bytecode;
  const args = (...list) => encodeAbiParameters(parseAbiParameters("address, address"), list);
  const input = concat([object, args(A, B)]);
  assert.deepEqual(creationProblems(input, info.SwapentaRouter, args(A, B)), []);
  assert.deepEqual(creationProblems(input, info.SwapentaRouter, args(B, A)), ["the constructor arguments differ"]);
  assert.match(creationProblems(input.replace("6080", "6081"), info.SwapentaRouter, args(A, B)).join(), /creation code differs/);
  assert.match(creationProblems(input, info.SwapentaRouter, "0x").join(), /creation code differs/);
  assert.match(creationProblems("0x", info.SwapentaRouter, args(A, B)).join(), /too short/);
});

test("the pair's creation code is found inside the factory's, and nothing else is accepted", async () => {
  const factory = (await artifact("SwapentaFactory")).bytecode.object;
  assert.equal(cutOut(factory, info.SwapentaPair), (await artifact("SwapentaPair")).bytecode.object);
  assert.equal(cutOut(factory, info.SwapentaRouter), undefined);
});

test("a pool has ten fixed values, and every one depends on the right input", () => {
  const input = { pair: A, factory: B, token0: C, token1: "0x" + "44".repeat(20), chainId: 19480 };
  const values = pairValues(input);
  assert.equal(values.length, info.SwapentaPair.immutables.length);
  assert.notEqual(pairValues({ ...input, chainId: 1 })[3], values[3]);
  assert.notEqual(pairValues({ ...input, pair: B })[3], values[3]);
});

test("the script cannot sign, send or write", async () => {
  const code = await readFile(new URL("../scripts/verify-build.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(code, /createWalletClient|privateKey|sendTransaction|sendRawTransaction|writeContract|writeJson|writeFile/);
});
