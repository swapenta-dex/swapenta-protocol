// Describes the compiled contracts: compiler, settings, source and bytecode hashes. Reads the Foundry build, never the network.
// Run after `forge build`:
//   node scripts/build-info.mjs testnet --write   writes deployments/build-info/testnet.json, and refuses to replace one that differs
//   node scripts/build-info.mjs testnet           compares the current build with that file
import { execFileSync } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { keccak256, toBytes } from "viem";
import { readJson, writeJson } from "./project.mjs";

const root = new URL("../", import.meta.url);

/** Contracts with a recorded address, and the ones that those contracts create by themselves. */
export const DEPLOYED = ["SwapentaFactory", "WQMS", "SwapentaRouter", "TestTokenKit", "SwapentaTokenCreator", "TestReferencePrice", "SwapentaCurve", "SwapentaTokenPictures"];
export const CREATED = { SwapentaPair: "SwapentaFactory", CreatedToken: "SwapentaTokenCreator", LaunchToken: "SwapentaCurve", TestToken: "TestTokenKit" };
const FILES = { TestToken: "TestTokenKit" };

/** One hash for a set of source files. Each line is "<path> <keccak256 of the file>", sorted by path. */
export function sourceHash(sources) {
  const lines = Object.keys(sources).sort().map((path) => `${path} ${sources[path].keccak256}\n`);
  return keccak256(toBytes(lines.join("")));
}

/** Where constructor values go in the runtime code, one list for each value. The compiler's own ids are left out: they change between builds. */
export function immutables({ immutableReferences = {} }) {
  return Object.values(immutableReferences)
    .map((places) => places.map(({ start, length }) => ({ start, length })).sort((a, b) => a.start - b.start))
    .sort((a, b) => a[0].start - b[0].start);
}

/** The fingerprint of one compiled contract. `readSource` returns the bytes of a source file as it is on disk now. */
export async function fingerprint(name, artifact, readSource) {
  const { metadata, bytecode, deployedBytecode } = artifact;
  const { settings, sources } = metadata;
  for (const [path, { keccak256: expected }] of Object.entries(sources)) {
    if (keccak256(await readSource(path)) !== expected) throw new Error(`${name}: ${path} changed after the build. Run forge build again.`);
  }
  const linked = [bytecode, deployedBytecode].some((code) => Object.keys(code.linkReferences ?? {}).length);
  if (linked) throw new Error(`${name} needs a linked library, and this script does not record one`);
  const [[file, contract]] = Object.entries(settings.compilationTarget);
  if (contract !== name) throw new Error(`The build file for ${name} describes ${contract}`);
  return {
    source: `${file}:${contract}`,
    compiler: {
      version: metadata.compiler.version,
      evmVersion: settings.evmVersion,
      optimizer: settings.optimizer,
      viaIR: settings.viaIR ?? false,
      metadata: settings.metadata,
      remappings: settings.remappings,
      libraries: settings.libraries,
    },
    sourceFiles: Object.keys(sources).length,
    sourceHash: sourceHash(sources),
    creationBytecodeHash: keccak256(bytecode.object),
    creationBytes: (bytecode.object.length - 2) / 2,
    runtimeBytecodeHash: keccak256(deployedBytecode.object),
    runtimeBytes: (deployedBytecode.object.length - 2) / 2,
    immutables: immutables(deployedBytecode),
  };
}

/** Every field that differs, as "<contract>.<field>". Any difference counts, and so does a missing or an extra contract. */
export function differences(recorded, built) {
  return [...new Set([...Object.keys(recorded), ...Object.keys(built)])].flatMap((name) => {
    if (!recorded[name]) return [`${name} is not in the record`];
    if (!built[name]) return [`${name} is not in the build`];
    return [...new Set([...Object.keys(recorded[name]), ...Object.keys(built[name])])]
      .filter((field) => JSON.stringify(recorded[name][field]) !== JSON.stringify(built[name][field]))
      .map((field) => `${name}.${field}`);
  });
}

export async function currentBuild() {
  const readSource = (path) => readFile(new URL(`contracts/${path}`, root));
  const entries = [...DEPLOYED, ...Object.keys(CREATED)].map(async (name) => {
    const artifact = await readJson(`contracts/out/${FILES[name] ?? name}.sol/${name}.json`);
    const info = await fingerprint(name, artifact, readSource);
    return [name, CREATED[name] ? { createdBy: CREATED[name], ...info } : info];
  });
  return Object.fromEntries(await Promise.all(entries));
}

/** The last commit that touched what the compiler reads. Refuses when any of it is not committed. */
function contractsCommit() {
  const git = (...args) => execFileSync("git", args, { cwd: fileURLToPath(root), encoding: "utf8" }).trim();
  const inputs = ["contracts/src", "contracts/foundry.toml", "contracts/package.json", "contracts/package-lock.json"];
  if (git("rev-parse", "--is-shallow-repository") === "true") throw new Error("Get the full history first: git fetch --unshallow");
  if (git("status", "--porcelain", "--", ...inputs)) throw new Error("The contracts have changes that are not committed");
  return git("log", "-1", "--format=%H", "--", ...inputs);
}

if (process.argv[1]?.endsWith("build-info.mjs")) {
  const [network, option] = process.argv.slice(2);
  // Mainnet has no contracts to describe, and a record for it would suggest otherwise.
  if (network !== "testnet" || (option && option !== "--write")) throw new Error("Usage: node scripts/build-info.mjs testnet [--write]");
  const path = `deployments/build-info/${network}.json`;
  const contracts = await currentBuild();
  const recorded = await readJson(path).catch((error) => (error.code === "ENOENT" ? null : Promise.reject(error)));
  if (!recorded && !option) throw new Error(`${path} does not exist yet`);
  const problems = recorded ? differences(recorded.contracts, contracts) : [];
  if (problems.length) {
    console.error(`MISMATCH  This build is not the recorded one:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    process.exit(1);
  }
  if (!recorded) {
    await mkdir(new URL("deployments/build-info/", root), { recursive: true });
    await writeJson(path, {
      about: "How the contracts in this repository compile. It says nothing about the code on the network: that comparison is separate. matchingCommit is the last commit that changed the contracts or their build settings. It is not proof that a contract was deployed from that commit. The runtime hash is taken with every constructor value set to zero, at the places listed under immutables.",
      schema: 1,
      network,
      matchingCommit: contractsCommit(),
      contracts,
    });
  }
  console.log(`${recorded ? "PASS  This build is the recorded one" : `Wrote ${path}`}: ${Object.keys(contracts).length} contracts`);
}
