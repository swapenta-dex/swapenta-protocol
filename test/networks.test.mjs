import { test } from "node:test";
import assert from "node:assert/strict";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { appNetworks, approvalText, configProblems, deployProblems, toViemChain } from "../lib/networks.mjs";
import { readJson } from "../scripts/project.mjs";

const testnet = await readJson("config/networks/testnet.json");
const mainnet = await readJson("config/networks/mainnet.json");
const emptyApproval = await readJson("config/mainnet-approval.json");
const owner = privateKeyToAccount(generatePrivateKey());
const treasury = privateKeyToAccount(generatePrivateKey()).address;
const bytecodeHash = "0x" + "ab".repeat(32);

// Invented values. They only stand in for a complete mainnet file.
const readyMainnet = {
  ...mainnet, enabled: true, chainId: 999_999, rpcUrl: "https://rpc.example.com",
  explorerUrl: "https://explorer.example.com", source: "https://docs.example.com", checkedOn: "2027-01-01",
};
const sign = async (over = {}) => ({
  ownerAddress: owner.address, treasury,
  audit: { auditor: "Example", reportUrl: "https://audit.example.com", bytecodeHash },
  signature: await owner.signMessage({ message: approvalText({ chainId: 999_999, treasury, bytecodeHash, ...over }) }),
});
const check = (over = {}) => deployProblems({ network: readyMainnet, testnet, treasury, bytecodeHash, ...over });

test("testnet is ready and mainnet, as shipped, is blocked", async () => {
  assert.deepEqual(await check({ network: testnet, approval: emptyApproval }), []);
  const problems = await check({ network: mainnet, approval: emptyApproval });
  assert.ok(problems.includes("QMS Mainnet is disabled"));
  assert.ok(problems.includes("the owner has not signed the approval"));
  assert.ok(problems.includes("no published audit report"));
});

test("enabling mainnet alone does not unlock it", async () => {
  const problems = await check({ approval: emptyApproval });
  assert.ok(problems.length >= 4);
});

test("a complete, audited and signed mainnet passes", async () => assert.deepEqual(await check({ approval: await sign() }), []));

test("each missing condition blocks on its own", async () => {
  const good = await sign();
  const cases = [
    [{ network: { ...readyMainnet, enabled: false } }, /disabled/],
    [{ network: { ...readyMainnet, chainId: testnet.chainId } }, /same as testnet/],
    [{ network: { ...readyMainnet, rpcUrl: testnet.rpcUrl } }, /rpcUrl points to a testnet/],
    [{ network: { ...readyMainnet, source: null } }, /source/],
    [{ bytecodeHash: "0x" + "cd".repeat(32) }, /not the audited code/],
    [{ treasury: owner.address }, /not the one the owner approved/],
    [{ approval: { ...good, audit: { ...good.audit, reportUrl: null } } }, /audit report/],
    [{ approval: { ...good, signature: null } }, /not signed/],
    [{ approval: await sign({ chainId: 5 }) }, /not signed/],
    [{ approval: { ...good, ownerAddress: treasury } }, /not signed/],
  ];
  for (const [over, expected] of cases) assert.match((await check({ approval: good, ...over })).join("; "), expected);
});

test("a missing treasury blocks testnet too", async () => {
  assert.match((await check({ network: testnet, treasury: undefined })).join(), /treasury/);
});

test("the app gets chains from config and only offers deployed networks", () => {
  assert.equal(toViemChain(testnet).id, testnet.chainId);
  assert.equal(toViemChain(testnet).testnet, true);
  assert.equal(toViemChain(readyMainnet).testnet, false);
  const networks = { testnet, mainnet };
  assert.deepEqual(appNetworks(networks, { testnet: { current: null }, mainnet: { current: null } }), []);
  const deployed = { current: { contracts: { SwapentaRouter: treasury } } };
  assert.deepEqual(appNetworks(networks, { testnet: deployed, mainnet: deployed }).map((n) => n.key), ["testnet"]);
  assert.deepEqual(appNetworks({ testnet, mainnet: readyMainnet }, { testnet: deployed, mainnet: deployed }).map((n) => n.key), ["testnet", "mainnet"]);
});

test("a broken address in config is reported", () => {
  assert.match(configProblems({ ...testnet, externalContracts: { multicall3: "0x12" } }).join(), /multicall3/);
});
