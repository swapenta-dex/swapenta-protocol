// Verifies a finished deployment on chain and makes it the current one. Older ones move to history.
// Usage: npm run record-deploy -- <testnet|mainnet> <file saved by the deploy page>
import { readFile } from "node:fs/promises";
import { verifyDeployment } from "../lib/deploy.mjs";
import { createBundle, httpProvider, loadNetwork, readJson, writeJson } from "./project.mjs";

const [name, file] = process.argv.slice(2);
const { network } = await loadNetwork(name);
if (!network.enabled) throw new Error(`${network.name} is disabled`);
const deployment = JSON.parse(await readFile(file, "utf8"));
const bundle = await createBundle(network, deployment.treasury);
const problems = await verifyDeployment({ provider: httpProvider(network.rpcUrl), bundle, deployment });
if (problems.length) {
  console.error(`Not recorded:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
  process.exit(1);
}
const record = await readJson(`deployments/${name}.json`);
if (record.current) record.history.unshift(record.current);
record.current = { ...deployment, recordedOn: new Date().toISOString().slice(0, 10) };
await writeJson(`deployments/${name}.json`, record);
console.log(`Recorded as the current ${network.name} deployment.`);
