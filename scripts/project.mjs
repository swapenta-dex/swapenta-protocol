// File access for the scripts: network files, build output and deployment records.
import { readFile, writeFile } from "node:fs/promises";
import { concat, keccak256 } from "viem";

const root = new URL("../", import.meta.url);
export const readJson = async (path) => JSON.parse(await readFile(new URL(path, root), "utf8"));
export const writeJson = (path, value) => writeFile(new URL(path, root), JSON.stringify(value, null, 2) + "\n");

export async function loadNetwork(name) {
  if (!["testnet", "mainnet"].includes(name)) throw new Error("Say which network: testnet or mainnet");
  return { network: await readJson(`config/networks/${name}.json`), testnet: await readJson("config/networks/testnet.json") };
}

/** Everything needed to deploy, taken from the current Foundry build. */
export async function createBundle(network, treasury) {
  const artifacts = {};
  for (const name of ["SwapentaFactory", "WQMS", "SwapentaRouter"]) {
    const out = await readJson(`contracts/out/${name}.sol/${name}.json`);
    artifacts[name] = {
      abi: out.abi,
      bytecode: out.bytecode.object,
      deployedBytecode: out.deployedBytecode.object,
      immutableReferences: out.deployedBytecode.immutableReferences ?? {},
    };
  }
  // The factory's bytecode contains the pair's, so this hash covers every contract.
  const bytecodeHash = keccak256(concat(Object.values(artifacts).map((a) => a.bytecode)));
  return { network, treasury, bytecodeHash, artifacts };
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
