// Builds the deploy page, which holds unsigned contract code only. Sends nothing.
// Usage: npm run prepare-deploy -- <testnet|mainnet>
import { deployProblems } from "../lib/networks.mjs";
import { buildDeployPage } from "./build-deploy-page.mjs";
import { createBundle, loadNetwork, readJson } from "./project.mjs";

const name = process.argv[2];
const { network, testnet } = await loadNetwork(name);
const { treasury } = network;
const bundle = await createBundle(network, treasury);
const approval = await readJson("config/mainnet-approval.json");
const problems = await deployProblems({ ...bundle, testnet, approval });
if (problems.length) {
  console.error(`BLOCKED: ${network.name}\n${problems.map((p) => `  - ${p}`).join("\n")}`);
  process.exit(1);
}
await buildDeployPage({ bundle, testnet, approval }, `dist/deploy-${name}`);
console.log(`Ready for ${network.name} (${network.chainId})\nTreasury: ${treasury}\nCode: ${bundle.bytecodeHash}\nPage: dist/deploy-${name}/index.html`);
