// The bonding curve, its test price and token pictures. Neither command signs or sends anything.
// npm run prepare-token-tools            builds dist/deploy-token-tools/index.html, which holds unsigned code
// npm run record-token-tools -- <file>   checks the finished deployment on chain, then adds its addresses to the testnet record
import { readFile } from "node:fs/promises";
import { verifyTokenTools } from "../lib/deploy.mjs";
import { buildDeployPage } from "./build-deploy-page.mjs";
import { httpProvider, loadNetwork, readJson, toolsBundle, writeJson } from "./project.mjs";

const [command, file] = process.argv.slice(2);
const { network } = await loadNetwork("testnet");
const record = await readJson("deployments/testnet.json");
const bundle = await toolsBundle(network, record.current.contracts);
const already = record.current.contracts.SwapentaCurve;
if (already) throw new Error(`Already recorded at ${already}`);

if (command === "prepare") {
  // What the owner reviewed. The page stops if the network would give anything else.
  bundle.expected = (await readJson("config/launch.json")).testnet.expected;
  await buildDeployPage({ bundle }, "dist/deploy-token-tools");
  console.log(`Ready for ${network.name} (${network.chainId})\nCode: ${bundle.bytecodeHash}\nPage: dist/deploy-token-tools/index.html`);
} else if (command === "record") {
  const deployment = JSON.parse(await readFile(file, "utf8"));
  const problems = await verifyTokenTools({ provider: httpProvider(network.rpcUrl), bundle, deployment });
  if (problems.length) {
    console.error(`Not recorded:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    process.exit(1);
  }
  Object.assign(record.current.contracts, deployment.contracts);
  Object.assign(record.current.transactions, deployment.transactions);
  await writeJson("deployments/testnet.json", record);
  console.log(`Recorded ${Object.values(deployment.contracts).join(" and ")} on ${network.name}.`);
} else throw new Error("Say prepare or record");
