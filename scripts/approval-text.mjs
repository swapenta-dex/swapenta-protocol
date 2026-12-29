// Prints the text the owner signs in their wallet to approve one specific mainnet deployment.
import { configProblems, approvalText } from "../lib/networks.mjs";
import { createBundle, loadNetwork, readJson } from "./project.mjs";

const { network, testnet } = await loadNetwork("mainnet");
const problems = configProblems(network, testnet);
const { treasury, audit } = await readJson("config/mainnet-approval.json");
const { bytecodeHash } = await createBundle(network, treasury);
if (!treasury) problems.push("treasury is missing from mainnet-approval.json");
if (audit.bytecodeHash !== bytecodeHash) problems.push("this code is not the audited code");
if (problems.length) {
  console.error(`Nothing to sign yet:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
  process.exit(1);
}
console.log(approvalText({ chainId: network.chainId, treasury, bytecodeHash }));
