import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const artifact = async (name) => JSON.parse(await readFile(new URL(`../contracts/out/${name}.sol/${name}.json`, import.meta.url), "utf8"));
const functions = ({ abi }) => abi.filter((x) => x.type === "function").map((x) => `${x.name} ${x.stateMutability}`).sort();

/** The instructions in runtime code, without pushed data or the metadata at the end. */
function instructions({ deployedBytecode }) {
  const code = Buffer.from(deployedBytecode.object.slice(2), "hex");
  const end = code.length - 2 - code.readUInt16BE(code.length - 2);
  const found = new Set();
  for (let i = 0; i < end; i++) {
    found.add(code[i]);
    if (code[i] >= 0x60 && code[i] <= 0x7f) i += code[i] - 0x5f;
  }
  return found;
}
const CREATE = 0xf0, CALL = 0xf1, CALLCODE = 0xf2, DELEGATECALL = 0xf4, CREATE2 = 0xf5, SELFDESTRUCT = 0xff;

test("a created token has the ERC-20 functions and nothing else", async () =>
  assert.deepEqual(functions(await artifact("CreatedToken")), [
    "allowance view", "approve nonpayable", "balanceOf view", "decimals view", "name view", "symbol view",
    "totalSupply view", "transfer nonpayable", "transferFrom nonpayable",
  ]));

test("the creator contract can only create", async () =>
  assert.deepEqual(functions(await artifact("SwapentaTokenCreator")), [
    "MAX_SUPPLY view", "create nonpayable", "creatorOf view", "isCreated view", "tokenAt view", "tokenCount view",
  ]));

test("neither contract can call out, borrow code or be destroyed", async () => {
  const token = instructions(await artifact("CreatedToken"));
  for (const op of [CREATE, CALL, CALLCODE, DELEGATECALL, CREATE2, SELFDESTRUCT]) assert.equal(token.has(op), false, op.toString(16));
  const creator = instructions(await artifact("SwapentaTokenCreator"));
  for (const op of [CREATE, CALL, CALLCODE, DELEGATECALL, SELFDESTRUCT]) assert.equal(creator.has(op), false, op.toString(16));
  assert.equal(creator.has(CREATE2), true);
});

test("every created token has the same code, so one verification describes them all", async () =>
  assert.deepEqual((await artifact("CreatedToken")).deployedBytecode.immutableReferences ?? {}, {}));
