// Token Creator only. Neither command signs or sends anything.
// npm run prepare-creator            builds dist/deploy-creator/index.html, which holds unsigned code
// npm run record-creator -- <file>   checks the finished deployment on chain, then adds its address to the testnet record
import { readFile } from "node:fs/promises";
import { verifyCreator } from "../lib/deploy.mjs";
import { buildDeployPage } from "./build-deploy-page.mjs";
import { creatorBundle, httpProvider, loadNetwork, readJson, writeJson } from "./project.mjs";

const [command, file] = process.argv.slice(2);
const { network } = await loadNetwork("testnet");
const bundle = await creatorBundle(network);
const record = await readJson("deployments/testnet.json");
const already = record.current.contracts.SwapentaTokenCreator;
if (already) throw new Error(`Already recorded at ${already}`);

if (command === "prepare") {
  await buildDeployPage({ bundle }, "dist/deploy-creator");
  console.log(`Ready for ${network.name} (${network.chainId})\nCode: ${bundle.bytecodeHash}\nPage: dist/deploy-creator/index.html`);
} else if (command === "record") {
  const deployment = JSON.parse(await readFile(file, "utf8"));
  const problems = await verifyCreator({ provider: httpProvider(network.rpcUrl), bundle, deployment });
  if (problems.length) {
    console.error(`Not recorded:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    process.exit(1);
  }
  Object.assign(record.current.contracts, deployment.contracts);
  Object.assign(record.current.transactions, deployment.transactions);
  await writeJson("deployments/testnet.json", record);
  console.log(`Recorded ${deployment.contracts.SwapentaTokenCreator} on ${network.name}.`);
} else throw new Error("Say prepare or record");
