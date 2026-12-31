// Deploys and verifies Swapenta through any EIP-1193 provider: MetaMask in the browser, or a local node in tests.
// It never sees a private key. The provider asks the wallet to sign each transaction.
import { encodeDeployData, encodeFunctionData, decodeFunctionResult, getAddress, getContractAddress, numberToHex } from "viem";
import { deployProblems } from "./networks.mjs";

const CONTRACTS = ["SwapentaFactory", "WQMS", "SwapentaRouter"];

/**
 * `sent` maps contract names to transaction hashes from an interrupted attempt. Those are waited for, not sent again.
 * Save the hash from every "waiting" step, because phones often reload the page while the wallet is open.
 */
export async function deploy({ provider, from, bundle, testnet, approval, sent = {}, onStep = () => {}, pollMs = 2_000 }) {
  const { network, treasury, bytecodeHash, artifacts } = bundle;
  const problems = await deployProblems({ network, testnet, approval, treasury, bytecodeHash });
  if (problems.length) throw new Error(`Deployment blocked: ${problems.join("; ")}`);
  await assertChain(provider, network);

  const contracts = {};
  const transactions = {};
  const send = async (name, args) => {
    await assertChain(provider, network); // the user can switch networks between signatures
    let hash = sent[name];
    if (!hash) {
      const data = encodeDeployData({ abi: artifacts[name].abi, bytecode: artifacts[name].bytecode, args });
      const estimate = BigInt(await provider.request({ method: "eth_estimateGas", params: [{ from, data }] }));
      onStep({ name, status: "signing" });
      hash = await provider.request({
        method: "eth_sendTransaction",
        params: [{ from, data, gas: numberToHex((estimate * 120n) / 100n) }],
      });
    }
    onStep({ name, status: "waiting", hash });
    const receipt = await waitForReceipt(provider, hash, pollMs);
    if (receipt.status !== "0x1") throw Object.assign(new Error(`${name} failed: ${hash}`), { failedContract: name });
    contracts[name] = getAddress(receipt.contractAddress);
    transactions[name] = hash;
    onStep({ name, status: "done", hash, address: contracts[name] });
  };

  await send("SwapentaFactory", [treasury]);
  if (network.wrappedNative) contracts.WQMS = getAddress(network.wrappedNative);
  else await send("WQMS", []);
  await send("SwapentaRouter", [contracts.SwapentaFactory, contracts.WQMS]);

  const deployment = { chainId: network.chainId, bytecodeHash, treasury: getAddress(treasury), contracts, transactions };
  const mismatches = await verifyDeployment({ provider, bundle, deployment });
  if (mismatches.length) throw new Error(`Deployed, but verification failed: ${mismatches.join("; ")}`);
  return deployment;
}

const TOOLS = ["TestReferencePrice", "SwapentaCurve", "SwapentaTokenPictures"];
const toolArgs = ({ creatorV1, factory, wqms, goalUsd, testUsd }, made) => ({
  TestReferencePrice: [testUsd],
  SwapentaCurve: [factory, wqms, made.TestReferencePrice, goalUsd],
  SwapentaTokenPictures: [creatorV1, made.SwapentaCurve],
});

/**
 * Works out the next transaction and sends nothing. Null when all three are deployed. It refuses to go on when anything
 * differs from what the owner reviewed: `bundle.expected` holds the address and gas of each contract.
 */
export async function nextTokenTool({ provider, from, bundle, contracts = {} }) {
  const { network, artifacts, expected } = bundle;
  // Mainnet has no path here, approved or not.
  if (!["testnet", "local"].includes(network.environment) || !network.enabled) throw new Error("The bonding curve is for test networks only");
  await assertChain(provider, network); // the user can switch networks between signatures
  const name = TOOLS.find((n) => !contracts[n]);
  const problems = await toolProblems({ provider, bundle, contracts });
  if (problems.length) throw new Error(`Stopped. An earlier contract is not as expected: ${problems.join("; ")}`);
  if (!name) return null;
  const data = encodeDeployData({ abi: artifacts[name].abi, bytecode: artifacts[name].bytecode, args: toolArgs(bundle, contracts)[name] });
  const read = async (method, params = []) => BigInt(await provider.request({ method, params }));
  const [gas, gasPrice, nonce, pending] = [await read("eth_estimateGas", [{ from, data }]), await read("eth_gasPrice"), await read("eth_getTransactionCount", [from, "latest"]), await read("eth_getTransactionCount", [from, "pending"])];
  if (nonce !== pending) throw new Error("Stopped. This account has another transaction waiting.");
  const address = getContractAddress({ from, nonce });
  const plan = expected?.[name];
  if (plan && address !== plan.address) throw new Error(`Stopped. The address would be ${address}, not the reviewed ${plan.address}. The account has sent another transaction.`);
  if (plan && (gas * 100n > BigInt(plan.gas) * 105n || gas * 100n < BigInt(plan.gas) * 95n)) throw new Error(`Stopped. The gas is ${gas}, and ${plan.gas} was reviewed.`);
  const limit = (gas * 120n) / 100n;
  return { name, number: TOOLS.indexOf(name) + 1, of: TOOLS.length, address, nonce: Number(nonce), gas, limit, cost: gas * gasPrice, transaction: { from, data, value: "0x0", gas: numberToHex(limit) } };
}

/** Waits for one sent transaction and checks the contract it made. Returns its address. */
export async function confirmTokenTool({ provider, bundle, contracts = {}, name, hash, pollMs = 2_000 }) {
  const receipt = await waitForReceipt(provider, hash, pollMs);
  if (receipt.status !== "0x1") throw Object.assign(new Error(`${name} failed: ${hash}`), { failedContract: name });
  const address = getAddress(receipt.contractAddress);
  const plan = bundle.expected?.[name];
  if (plan && address !== plan.address) throw new Error(`Stopped. ${name} is at ${address}, not at the reviewed ${plan.address}.`);
  const problems = await toolProblems({ provider, bundle, contracts: { ...contracts, [name]: address } });
  if (problems.length) throw new Error(`Stopped. ${name} was deployed, but a check failed: ${problems.join("; ")}`);
  return address;
}

/** All three in a row, for tests on a local node. The deploy page signs them one at a time with the two functions above. */
export async function deployTokenTools({ provider, from, bundle, sent = {}, onStep = () => {}, pollMs = 2_000 }) {
  const contracts = {};
  const transactions = {};
  for (const name of TOOLS) {
    let hash = sent[name];
    if (!hash) hash = await provider.request({ method: "eth_sendTransaction", params: [(await nextTokenTool({ provider, from, bundle, contracts })).transaction] });
    onStep({ name, status: "waiting", hash });
    contracts[name] = await confirmTokenTool({ provider, bundle, contracts, name, hash, pollMs });
    transactions[name] = hash;
  }
  const deployment = { chainId: bundle.network.chainId, bytecodeHash: bundle.bytecodeHash, contracts, transactions };
  const problems = await verifyTokenTools({ provider, bundle, deployment });
  if (problems.length) throw new Error(`Deployed, but verification failed: ${problems.join("; ")}`);
  return deployment;
}

/** Compares a finished deployment with this build. */
export async function verifyTokenTools({ provider, bundle, deployment }) {
  const problems = [];
  await assertChain(provider, bundle.network);
  if (deployment.chainId !== bundle.network.chainId) problems.push("deployment belongs to another chain");
  if (deployment.bytecodeHash !== bundle.bytecodeHash) problems.push("deployment was made from another build");
  for (const name of TOOLS) if (!deployment.contracts[name]) problems.push(`${name} is missing`);
  return [...problems, ...(await toolProblems({ provider, bundle, contracts: deployment.contracts }))];
}

/** Compares the code of the given contracts with this build, and reads back every address and number they were given. */
async function toolProblems({ provider, bundle, contracts }) {
  const { artifacts, creatorV1, factory, wqms, goalUsd, testUsd } = bundle;
  const problems = [];
  const made = TOOLS.filter((name) => contracts[name]);
  for (const name of made) {
    const code = await provider.request({ method: "eth_getCode", params: [contracts[name], "latest"] });
    if (code === "0x") problems.push(`${name} has no code`);
    else if (!sameCode(code, artifacts[name])) problems.push(`${name} code differs from this build`);
  }
  if (problems.length) return problems;
  for (const [name, functionName, expected] of [
    ["TestReferencePrice", "USD", testUsd], ["SwapentaCurve", "priceSource", contracts.TestReferencePrice], ["SwapentaCurve", "goalUsd", goalUsd],
    ["SwapentaCurve", "currentGoal", (BigInt(goalUsd) * 10n ** 18n) / BigInt(testUsd)],
    ["SwapentaCurve", "factory", factory], ["SwapentaCurve", "wqms", wqms],
    ["SwapentaTokenPictures", "creatorV1", creatorV1], ["SwapentaTokenPictures", "creatorV2", contracts.SwapentaCurve],
  ].filter(([name]) => made.includes(name))) {
    const { abi } = artifacts[name];
    const raw = await provider.request({ method: "eth_call", params: [{ to: contracts[name], data: encodeFunctionData({ abi, functionName }) }, "latest"] });
    const actual = String(decodeFunctionResult({ abi, functionName, data: raw }));
    if (actual.toLowerCase() !== String(expected).toLowerCase()) problems.push(`${name}.${functionName} is ${actual}`);
  }
  return problems;
}

/** Compares what is on chain with this build and with the expected wiring. */
export async function verifyDeployment({ provider, bundle, deployment }) {
  const { network, artifacts, treasury } = bundle;
  const { contracts } = deployment;
  const problems = [];
  await assertChain(provider, network);
  if (deployment.chainId !== network.chainId) problems.push("deployment belongs to another chain");

  for (const name of CONTRACTS) {
    const code = await provider.request({ method: "eth_getCode", params: [contracts[name], "latest"] });
    const external = name === "WQMS" && network.wrappedNative;
    if (code === "0x") problems.push(`${name} has no code`);
    else if (!external && !sameCode(code, artifacts[name])) problems.push(`${name} code differs from this build`);
  }
  if (problems.length) return problems;

  const expect = async (name, functionName, expected) => {
    const { abi } = artifacts[name];
    const data = encodeFunctionData({ abi, functionName });
    const raw = await provider.request({ method: "eth_call", params: [{ to: contracts[name], data }, "latest"] });
    const actual = decodeFunctionResult({ abi, functionName, data: raw });
    if (actual.toLowerCase() !== expected.toLowerCase()) problems.push(`${name}.${functionName} is ${actual}`);
  };
  await expect("SwapentaFactory", "treasury", treasury);
  await expect("SwapentaRouter", "factory", contracts.SwapentaFactory);
  await expect("SwapentaRouter", "wqms", contracts.WQMS);
  return problems;
}

/** Constructor-set immutables are zero in the build output, so they are blanked before comparing. */
function sameCode(onChain, { deployedBytecode, immutableReferences }) {
  if (onChain.length !== deployedBytecode.length) return false;
  let code = onChain;
  for (const { start, length } of Object.values(immutableReferences).flat()) {
    const at = 2 + start * 2;
    code = code.slice(0, at) + "0".repeat(length * 2) + code.slice(at + length * 2);
  }
  return code === deployedBytecode;
}

async function assertChain(provider, network) {
  const id = Number(await provider.request({ method: "eth_chainId" }));
  if (id !== network.chainId) throw new Error(`Wrong network: wallet is on ${id}, expected ${network.chainId}`);
}

async function waitForReceipt(provider, hash, pollMs, timeoutMs = 15 * 60_000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const receipt = await provider.request({ method: "eth_getTransactionReceipt", params: [hash] });
    if (receipt) return receipt;
    await new Promise((resolve) => setTimeout(resolve, pollMs));
  }
  throw new Error(`Still pending. Do not deploy again before checking ${hash} on the explorer.`);
}
