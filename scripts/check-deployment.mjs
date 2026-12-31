// Compares the live contracts with this repository. Run after `forge build`, with: npm run check-live
import { createPublicClient, http, parseAbi } from "viem";
import { readJson } from "./project.mjs";

const network = await readJson("config/networks/testnet.json");
const { contracts } = (await readJson("deployments/testnet.json")).current;
const { kit, tokens } = await readJson("config/tokens/testnet.json");
const client = createPublicClient({ transport: http(network.rpcUrl, { retryCount: 5 }) });
const abi = parseAbi(["function getPair(address, address) view returns (address)", "function treasury() view returns (address)"]);

const artifact = (name) => readJson(`contracts/out/${name}.sol/${name}.json`);
async function matches(name, address) {
  const { object, immutableReferences = {} } = (await artifact(name)).deployedBytecode;
  const code = await client.getCode({ address });
  const [built, live] = [object, code ?? "0x"].map((hex) => Buffer.from(hex.slice(2), "hex"));
  for (const { start, length } of Object.values(immutableReferences).flat()) for (const b of [built, live]) b.fill(0, start, start + length);
  return built.length > 0 && built.equals(live);
}

const targets = Object.entries(contracts).concat(kit ? [["TestTokenKit", kit.address]] : []);
const unit = tokens.find((t) => t.symbol === "tUSD").address;
for (const [symbol, address] of [["QMS", contracts.WQMS], ...tokens.map((t) => [t.symbol, t.address])]) {
  if (address === unit) continue;
  targets.push(["SwapentaPair", await client.readContract({ address: contracts.SwapentaFactory, abi, functionName: "getPair", args: [address, unit] }), `${symbol} and tUSD pool`]);
}
let failed = 0;
const report = (ok, text) => (console.log(`${ok ? "PASS" : "FAIL"}  ${text}`), ok || failed++);
for (const [name, address, label = name] of targets) report(await matches(name, address), `${label} at ${address} is the code in this repository`);
const treasury = await client.readContract({ address: contracts.SwapentaFactory, abi, functionName: "treasury" });
report(treasury.toLowerCase() === network.treasury.toLowerCase(), "treasury is the recorded wallet");
process.exit(failed ? 1 : 0);
