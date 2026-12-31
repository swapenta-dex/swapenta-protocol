import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { checkNetwork } from "../scripts/check-network.mjs";

// Without its backup, so these tests never leave this computer.
const config = { ...JSON.parse(await readFile(new URL("../config/networks/testnet.json", import.meta.url), "utf8")), backupReadUrls: [] };
const NOW = 1_800_000_000_000;
const hex = (n) => "0x" + n.toString(16);

async function run(overrides = {}, backup = null) {
  const chain = { id: config.chainId, age: 12, lag: 2, gasLimit: 36_000_000, code: "0x6000", createError: false, ...overrides };
  const server = createServer(async (req, res) => {
    let raw = "";
    for await (const c of req) raw += c;
    const { method, params } = JSON.parse(raw);
    const reply = (x) => res.end(JSON.stringify({ jsonrpc: "2.0", id: 1, ...x }));
    if (req.url === "/backup" && backup.status) return res.writeHead(backup.status).end();
    if (method === "eth_chainId") return reply({ result: hex(req.url === "/backup" ? backup.id : chain.id) });
    if (method === "eth_getCode") return reply({ result: chain.code });
    if (method === "eth_estimateGas")
      return reply(chain.createError ? { error: { code: -32000, message: "creation disabled" } } : { result: hex(53_500) });
    if (req.url === "/backup" && method === "eth_blockNumber") return reply({ result: hex(1000 - backup.behind) });
    const number = params[0] === "finalized" ? 1000 - chain.lag : 1000;
    reply({ result: { number: hex(number), timestamp: hex(NOW / 1000 - chain.age), gasLimit: hex(chain.gasLimit) } });
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    const url = `http://127.0.0.1:${server.address().port}`;
    return await checkNetwork({ ...config, backupReadUrls: backup ? [`${url}/backup`] : [] }, url, NOW);
  } finally {
    server.close();
    server.closeAllConnections();
  }
}
const failed = (rs) => rs.filter((r) => !r.ok).map((r) => r.name);

test("healthy chain passes", async () => assert.deepEqual(failed(await run()), []));
test("wrong chain fails", async () => assert.deepEqual(failed(await run({ id: 1 })), ["chain id"]));
test("stalled chain fails", async () => assert.deepEqual(failed(await run({ age: 7200 })), ["latest block is recent"]));
test("paused finality fails", async () => assert.deepEqual(failed(await run({ lag: 500 })), ["finality is advancing"]));
test("low gas limit fails", async () => assert.deepEqual(failed(await run({ gasLimit: 5_000_000 })), ["block gas limit"]));
test("missing contracts fail", async () => assert.equal(failed(await run({ code: "0x" })).length, 3));
test("refused creation fails", async () =>
  assert.deepEqual(failed(await run({ createError: true })), ["contract creation is accepted (simulated)"]));
test("unreachable RPC fails every check", async () => {
  const rs = await checkNetwork(config, "http://127.0.0.1:1", NOW);
  assert.equal(failed(rs).length, rs.length);
});
test("a backup must be the same chain and close behind", async () => {
  assert.deepEqual(failed(await run({}, { id: config.chainId, behind: 1 })), []);
  assert.equal(failed(await run({}, { id: 1, behind: 1 })).length, 1);
  assert.equal(failed(await run({}, { id: config.chainId, behind: 500 })).length, 1);
});
test("a backup that limits requests is reported as not checked, and any other failure still fails", async () => {
  const limited = await run({}, { status: 429 });
  assert.deepEqual(failed(limited), []);
  assert.deepEqual(limited.filter((r) => r.skipped).map((r) => r.name.split(" ")[0]), ["backup"]);
  assert.equal(failed(await run({}, { status: 500 })).length, 1);
});
