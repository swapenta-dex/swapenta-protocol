// Runs the real deployment code against a throwaway local node. Needs Foundry and `forge build`.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { deploy, deployCreator, verifyCreator, verifyDeployment } from "../lib/deploy.mjs";
import { createBundle, creatorBundle, httpProvider, readJson } from "../scripts/project.mjs";

const PORT = 18_545;
const provider = httpProvider(`http://127.0.0.1:${PORT}`);
const testnet = await readJson("config/networks/testnet.json");
const local = { environment: "local", enabled: true, name: "Local", chainId: 31_337, nativeCurrency: testnet.nativeCurrency, wrappedNative: null };
let node, from, treasury;

before(async () => {
  node = spawn("anvil", ["--port", PORT, "--chain-id", "31337", "--silent"], { stdio: "ignore" });
  for (let i = 0; i < 100; i++) {
    try {
      [from, treasury] = await provider.request({ method: "eth_accounts" });
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  throw new Error("anvil did not start");
});
after(() => node.kill());

const run = async (network, extra = {}) =>
  deploy({ provider, from, testnet, bundle: await createBundle(network, treasury), pollMs: 20, ...extra });

test("deploys, verifies and can be repeated with fresh contracts", async () => {
  const steps = [];
  const first = await run(local, { onStep: (s) => steps.push(`${s.name}:${s.status}`) });
  assert.equal(steps.filter((s) => s.endsWith(":done")).length, 3);
  const second = await run(local);
  assert.notEqual(first.contracts.SwapentaRouter, second.contracts.SwapentaRouter);
});

test("reuses an official wrapped token when the network has one", async () => {
  const { contracts } = await run(local);
  const reused = await run({ ...local, wrappedNative: contracts.WQMS });
  assert.equal(reused.contracts.WQMS, contracts.WQMS);
  assert.equal(reused.transactions.WQMS, undefined);
});

test("verification spots swapped contracts, wrong wiring and a wrong treasury", async () => {
  const deployment = await run(local);
  const other = await run(local);
  const bundle = await createBundle(local, treasury);
  const verify = (contracts, b = bundle) =>
    verifyDeployment({ provider, bundle: b, deployment: { ...deployment, contracts: { ...deployment.contracts, ...contracts } } });
  assert.deepEqual(await verify({}), []);
  assert.match((await verify({ SwapentaFactory: deployment.contracts.WQMS })).join(), /code differs/);
  assert.match((await verify({ SwapentaRouter: from })).join(), /no code/);
  assert.match((await verify({ SwapentaRouter: other.contracts.SwapentaRouter })).join(), /SwapentaRouter.factory/);
  assert.match((await verify({}, await createBundle(local, from))).join(), /treasury/);
});

test("sends nothing on the wrong chain or on a blocked mainnet", async () => {
  const nonce = () => provider.request({ method: "eth_getTransactionCount", params: [from, "latest"] });
  const start = await nonce();
  await assert.rejects(run(testnet), /Wrong network/);
  const mainnet = await readJson("config/networks/mainnet.json");
  await assert.rejects(run(mainnet, { approval: await readJson("config/mainnet-approval.json") }), /Deployment blocked/);
  // Even with invented complete settings, pointed at this node, it needs the audit and the signature.
  const forced = { ...mainnet, enabled: true, chainId: 31_337, rpcUrl: "https://a.example.com", explorerUrl: "https://b.example.com", source: "https://c.example.com", checkedOn: "2027-01-01" };
  await assert.rejects(run(forced), /no published audit report.*owner has not signed/);
  assert.equal(await nonce(), start);
});

test("an interrupted deployment resumes without sending anything twice", async () => {
  const sent = {};
  const stopAt = (limit) => ({ name, status, hash }) => {
    if (status === "waiting") sent[name] = hash;
    if (status === "waiting" && Object.keys(sent).length === limit) throw new Error("page reloaded");
  };
  const nonce = async () => Number(await provider.request({ method: "eth_getTransactionCount", params: [from, "latest"] }));
  const start = await nonce();
  await assert.rejects(run(local, { sent, onStep: stopAt(2) }), /page reloaded/);
  const deployment = await run(local, { sent, onStep: stopAt(9) });
  assert.equal(await nonce(), start + 3);
  assert.equal(deployment.transactions.WQMS, sent.WQMS);
});

test("Token Creator: one transaction, never repeated, checked against this build, and never on mainnet", async () => {
  const count = async () => Number(await provider.request({ method: "eth_getTransactionCount", params: [from, "latest"] }));
  const bundle = await creatorBundle(local);
  const start = await count();
  const saved = {};
  const onStep = ({ name, status, hash }) => status === "waiting" && (saved[name] = hash);
  const first = await deployCreator({ provider, from, bundle, onStep, pollMs: 20 });
  assert.equal(await count(), start + 1);
  const again = await deployCreator({ provider, from, bundle, sent: saved, pollMs: 20 });
  assert.deepEqual(again, first);
  assert.equal(await count(), start + 1);

  const other = (await deploy({ provider, from, testnet, bundle: await createBundle(local, treasury), pollMs: 20 })).contracts.WQMS;
  const verify = (change) => verifyCreator({ provider, bundle, deployment: { ...first, ...change } });
  assert.match((await verify({ contracts: { SwapentaTokenCreator: other } })).join(), /code differs/);
  assert.match((await verify({ contracts: { SwapentaTokenCreator: from } })).join(), /no code/);
  assert.match((await verify({ bytecodeHash: "0x00" })).join(), /another build/);

  const before = await count();
  await assert.rejects(deployCreator({ provider, from, bundle: { ...bundle, network: { ...local, environment: "mainnet" } } }), /test networks only/);
  await assert.rejects(deployCreator({ provider, from, bundle: { ...bundle, network: { ...local, chainId: 19480 } } }), /Wrong network/);
  assert.equal(await count(), before);
});
