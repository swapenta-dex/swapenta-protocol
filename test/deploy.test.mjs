// Runs the real deployment code against a throwaway local node. Needs Foundry and `forge build`.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { deploy, deployTokenTools, nextTokenTool, verifyDeployment, verifyTokenTools } from "../lib/deploy.mjs";
import { createBundle, httpProvider, readJson, toolsBundle } from "../scripts/project.mjs";

const PORT = 18_545;
const provider = httpProvider(`http://127.0.0.1:${PORT}`);
const testnet = await readJson("config/networks/testnet.json");
const local = { environment: "local", enabled: true, name: "Local", chainId: 31_337, nativeCurrency: testnet.nativeCurrency, wrappedNative: null };
const first = provider;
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

test("Bonding curve, test price and pictures: three transactions, never repeated, checked against this build, and never on mainnet", async (t) => {
  const live = { SwapentaTokenCreator: "0xF18800B99794e85d45959f1D33e5e0F220C0F74D", SwapentaFactory: null, SwapentaRouter: null, WQMS: null };
  // the test price refuses every network but QMS Testnet, even at deployment
  await assert.rejects(deployTokenTools({ provider: first, from, bundle: await toolsBundle(local, live), pollMs: 20 }), /revert/);
  const second = spawn("anvil", ["--port", PORT + 1, "--chain-id", "19480", "--silent"], { stdio: "ignore" });
  t.after(() => second.kill());
  const provider = httpProvider(`http://127.0.0.1:${PORT + 1}`);
  for (let i = 0; i < 100 && !(await provider.request({ method: "eth_chainId" }).catch(() => null)); i++) await new Promise((r) => setTimeout(r, 100));
  const qms = { ...local, chainId: 19480 };
  const count = async () => Number(await provider.request({ method: "eth_getTransactionCount", params: [from, "latest"] }));
  Object.assign(live, (await deploy({ provider, from, testnet, bundle: await createBundle(qms, treasury), pollMs: 20 })).contracts);
  const bundle = await toolsBundle(qms, live);
  const start = await count();
  const saved = {};
  const onStep = ({ name, status, hash }) => status === "waiting" && (saved[name] = hash);
  const done = await deployTokenTools({ provider, from, bundle, onStep, pollMs: 20 });
  assert.equal(await count(), start + 3);
  assert.deepEqual(await deployTokenTools({ provider, from, bundle, sent: saved, pollMs: 20 }), done);
  assert.equal(await count(), start + 3);
  // stopped after the first signature: only the other two are sent
  await deployTokenTools({ provider, from, bundle, sent: { TestReferencePrice: saved.TestReferencePrice }, pollMs: 20 });
  assert.equal(await count(), start + 5);

  const other = await deployTokenTools({ provider, from, bundle, pollMs: 20 });
  const verify = (contracts, b = bundle, change = {}) => verifyTokenTools({ provider, bundle: b, deployment: { ...done, ...change, contracts: { ...done.contracts, ...contracts } } });
  assert.deepEqual(await verify({}), []);
  assert.match((await verify({ SwapentaCurve: other.contracts.SwapentaCurve })).join(), /creatorV2 is/);
  assert.match((await verify({}, await toolsBundle(qms, { ...live, SwapentaTokenCreator: from }))).join(), /creatorV1 is/);
  assert.match((await verify({}, await toolsBundle(qms, { ...live, SwapentaFactory: from }))).join(), /factory is/);
  assert.match((await verify({}, await toolsBundle(qms, { ...live, WQMS: from }))).join(), /wqms is/);
  assert.match((await verify({ SwapentaCurve: done.contracts.SwapentaTokenPictures })).join(), /code differs/);
  assert.match((await verify({ SwapentaTokenPictures: from })).join(), /no code/);
  assert.match((await verify({ TestReferencePrice: other.contracts.TestReferencePrice })).join(), /priceSource is/);
  assert.match((await verify({}, { ...bundle, goalUsd: "1" })).join(), /goalUsd is/);
  assert.match((await verify({}, { ...bundle, testUsd: "1" })).join(), /USD is/);
  assert.match((await verify({}, bundle, { bytecodeHash: "0x00" })).join(), /another build/);

  // preparing sends nothing, and it stops when the address or the gas is not what was reviewed
  const plan = await nextTokenTool({ provider, from, bundle });
  const reviewed = (change) => ({ ...bundle, expected: { TestReferencePrice: { address: plan.address, gas: String(plan.gas), ...change } } });
  const at = await count();
  assert.equal(plan.name, "TestReferencePrice");
  assert.equal(plan.transaction.to, undefined);
  assert.equal(plan.transaction.value, "0x0");
  assert.equal((await nextTokenTool({ provider, from, bundle: reviewed() })).address, plan.address);
  await assert.rejects(nextTokenTool({ provider, from, bundle: reviewed({ address: from }) }), /not the reviewed/);
  await assert.rejects(nextTokenTool({ provider, from, bundle: reviewed({ gas: String(plan.gas * 2n) }) }), /gas is/);
  await assert.rejects(nextTokenTool({ provider, from, bundle, contracts: { TestReferencePrice: done.contracts.SwapentaTokenPictures } }), /earlier contract/);
  assert.equal(await nextTokenTool({ provider, from, bundle, contracts: done.contracts }), null);
  assert.equal(await count(), at);

  const before = await count();
  await assert.rejects(deployTokenTools({ provider, from, bundle: { ...bundle, network: { ...qms, environment: "mainnet" } } }), /test networks only/);
  await assert.rejects(deployTokenTools({ provider, from, bundle: { ...bundle, network: { ...qms, chainId: 1 } } }), /Wrong network/);
  assert.equal(await count(), before);
});
