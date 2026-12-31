// File access for the scripts: network files, build output and deployment records.
import { readFile, readdir, writeFile } from "node:fs/promises";
import { concat, keccak256, parseEther } from "viem";

const root = new URL("../", import.meta.url);
export const readJson = async (path) => JSON.parse(await readFile(new URL(path, root), "utf8"));
export const writeJson = (path, value) => writeFile(new URL(path, root), JSON.stringify(value, null, 2) + "\n");

/** Every network in the registry: one file each in config/networks. */
export async function listNetworks() {
  const names = (await readdir(new URL("config/networks/", root))).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort();
  return Object.fromEntries(await Promise.all(names.map(async (name) => [name, await readJson(`config/networks/${name}.json`)])));
}

export async function loadNetwork(name) {
  const networks = await listNetworks();
  if (!Object.hasOwn(networks, name)) throw new Error(`Say which network: ${Object.keys(networks).join(" or ")}`);
  return { network: networks[name], testnet: networks.testnet };
}

async function artifact(name) {
  const out = await readJson(`contracts/out/${name}.sol/${name}.json`);
  return {
    abi: out.abi,
    bytecode: out.bytecode.object,
    deployedBytecode: out.deployedBytecode.object,
    immutableReferences: out.deployedBytecode.immutableReferences ?? {},
  };
}

/** Everything needed to deploy, taken from the current Foundry build. */
export async function createBundle(network, treasury) {
  const artifacts = {};
  for (const name of ["SwapentaFactory", "WQMS", "SwapentaRouter"]) artifacts[name] = await artifact(name);
  // The factory's bytecode contains the pair's, so this hash covers every contract.
  const bytecodeHash = keccak256(concat(Object.values(artifacts).map((a) => a.bytecode)));
  return { network, treasury, bytecodeHash, artifacts };
}

/** The same for the bonding curve, its test price and token pictures. They work with the contracts that are already live. */
export async function toolsBundle(network, live) {
  const artifacts = {};
  for (const name of ["TestReferencePrice", "SwapentaCurve", "SwapentaTokenPictures"]) artifacts[name] = await artifact(name);
  const { goalUsd, testUsdPerQms } = (await readJson("config/launch.json")).testnet;
  return { kind: "tools", goalUsd: String(parseEther(goalUsd)), testUsd: String(parseEther(testUsdPerQms)), network, creatorV1: live.SwapentaTokenCreator, factory: live.SwapentaFactory, wqms: live.WQMS, bytecodeHash: keccak256(concat(Object.values(artifacts).map((a) => a.bytecode))), artifacts };
}

export function httpProvider(url) {
  return {
    async request({ method, params = [] }) {
      const res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.json();
      if (body.error) throw new Error(`${body.error.code}: ${body.error.message}`);
      return body.result;
    },
  };
}
