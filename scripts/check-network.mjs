// Read-only health check of a network. Uses no keys.
// Usage: npm run check -- [testnet|mainnet]
import { pathToFileURL } from "node:url";
import { configProblems } from "../lib/networks.mjs";
import { httpProvider, loadNetwork } from "./project.mjs";

const MAX_BLOCK_AGE_S = 300; // blocks target 10s but follow a lottery, so allow long gaps
const MAX_FINALITY_LAG = 60;
const MIN_GAS_LIMIT = 15_000_000;
const PROBE_FROM = "0x000000000000000000000000000000000000dEaD";
const PROBE_INITCODE = "0x60006000526001601ff3"; // deploys a contract whose code is 0x00

export async function checkNetwork(config, url = config.rpcUrl, now = Date.now()) {
  const provider = httpProvider(url);
  const rpc = (method, params) => provider.request({ method, params });
  const results = [];
  const check = async (name, fn) => {
    try {
      const [ok, detail, skipped] = await fn();
      results.push({ name, ok, detail, ...(skipped && { skipped }) });
    } catch (err) {
      results.push({ name, ok: false, detail: err.message });
    }
  };

  let latest;
  await check("chain id", async () => {
    const id = Number(await rpc("eth_chainId"));
    return [id === config.chainId, `${id} (expected ${config.chainId})`];
  });
  await check("latest block is recent", async () => {
    latest = await rpc("eth_getBlockByNumber", ["latest", false]);
    const age = Math.round(now / 1000 - Number(latest.timestamp));
    return [age <= MAX_BLOCK_AGE_S, `#${Number(latest.number)}, ${age}s old`];
  });
  await check("finality is advancing", async () => {
    if (!latest) throw new Error("no latest block");
    const fin = await rpc("eth_getBlockByNumber", ["finalized", false]);
    const lag = Number(latest.number) - Number(fin.number);
    return [lag <= MAX_FINALITY_LAG, `${lag} blocks behind latest`];
  });
  await check("block gas limit", async () => {
    if (!latest) throw new Error("no latest block");
    const gas = Number(latest.gasLimit);
    return [gas >= MIN_GAS_LIMIT, `${gas}`];
  });
  for (const backup of config.backupReadUrls ?? []) {
    await check(`backup ${new URL(backup).host}`, async () => {
      const ask = (method, params = []) => httpProvider(backup).request({ method, params });
      let id, number;
      try {
        [id, number] = [Number(await ask("eth_chainId")), Number(await ask("eth_blockNumber"))];
      } catch (error) {
        // The explorer limits requests per address, and shared build machines often reach it. That says nothing about the network.
        if (error.message === "HTTP 429") return [true, "it limited this computer's requests", true];
        throw error;
      }
      const behind = Number(latest?.number ?? 0) - number;
      return [id === config.chainId && behind <= MAX_FINALITY_LAG, `chain ${id}, ${Math.max(0, behind)} blocks behind`];
    });
  }
  for (const [name, address] of Object.entries(config.externalContracts)) {
    await check(`code at ${name}`, async () => {
      const code = await rpc("eth_getCode", [address, "latest"]);
      return [code.length > 2, `${(code.length - 2) / 2} bytes`];
    });
  }
  await check("contract creation is accepted (simulated)", async () => {
    const gas = Number(await rpc("eth_estimateGas", [{ from: PROBE_FROM, data: PROBE_INITCODE }]));
    return [gas > 53_000, `${gas} gas`];
  });
  return results;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { network, testnet } = await loadNetwork(process.argv[2] ?? "testnet");
  const problems = configProblems(network, testnet);
  if (problems.length) {
    console.error(`${network.name} is not configured:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    process.exit(1);
  }
  const results = await checkNetwork(network);
  for (const r of results) console.log(`${r.skipped ? "NOT CHECKED" : r.ok ? "PASS" : "FAIL"}  ${r.name}: ${r.detail}`);
  process.exitCode = results.every((r) => r.ok) ? 0 : 1;
}
