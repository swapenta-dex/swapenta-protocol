// Network rules shared by the scripts and, later, the web app. No file access here, so it also runs in a browser.
import { isAddress, verifyMessage, zeroAddress } from "viem";

const isUrl = (value, protocol) => {
  try {
    return new URL(value).protocol === protocol;
  } catch {
    return false;
  }
};

// Chains where coins have a price. A file for one of these can never call itself a testnet and skip the mainnet locks.
const REAL_MONEY = new Set([1, 10, 56, 100, 137, 324, 8453, 42161, 43114, 59144, 534352]);

/** Lists what is wrong with a network file. An empty list means it is complete. */
export function configProblems(network, testnet) {
  const problems = [];
  const need = (ok, message) => ok || problems.push(message);
  need(["testnet", "mainnet", "local"].includes(network.environment), "environment is not recognised");
  need(Number.isSafeInteger(network.chainId) && network.chainId > 0, "chainId is missing");
  need(network.nativeCurrency?.symbol && network.nativeCurrency.decimals === 18, "nativeCurrency is incomplete");
  for (const [key, value] of Object.entries(network.externalContracts ?? {}))
    need(isAddress(value ?? ""), `externalContracts.${key} is not a valid address`);
  need(network.wrappedNative === null || isAddress(network.wrappedNative ?? ""), "wrappedNative is not a valid address");
  if (network.environment === "local") return problems;

  need(isUrl(network.rpcUrl, "https:"), "rpcUrl must be an https address");
  need(isUrl(network.explorerUrl, "https:"), "explorerUrl must be an https address");
  need((network.backupReadUrls ?? []).every((url) => isUrl(url, "https:") && url !== network.rpcUrl), "backupReadUrls must be other https addresses");
  need(network.environment === "mainnet" || !REAL_MONEY.has(network.chainId), "this chain ID belongs to a network with real money, so environment must be mainnet");
  need(isUrl(network.source, "https:"), "source must link to the official page the values came from");
  need(/^\d{4}-\d{2}-\d{2}$/.test(network.checkedOn ?? ""), "checkedOn must be the date the values were checked");
  if (network.environment === "mainnet") {
    need(testnet && network.chainId !== testnet.chainId, "chainId is the same as testnet");
    for (const key of ["rpcUrl", "webSocketUrl", "explorerUrl", "verifierUrl"])
      need(!/testnet/i.test(network[key] ?? ""), `${key} points to a testnet`);
    need(!(network.backupReadUrls ?? []).some((url) => /testnet/i.test(url)), "backupReadUrls points to a testnet");
  }
  return problems;
}

/** The exact text the owner signs. It names the chain, the treasury and the audited code, so it approves nothing else. */
export function approvalText({ chainId, treasury, bytecodeHash }) {
  return [
    "I approve deploying Swapenta to QMS Mainnet.",
    `Chain ID: ${chainId}`,
    `Treasury: ${treasury}`,
    `Audited code: ${bytecodeHash}`,
  ].join("\n");
}

/** Lists every reason not to deploy. Mainnet stays blocked until all of them are gone. */
export async function deployProblems({ network, testnet, approval, treasury, bytecodeHash }) {
  const problems = configProblems(network, testnet);
  if (!network.enabled) problems.unshift(`${network.name} is disabled`);
  if (!isAddress(treasury ?? "") || treasury === zeroAddress) problems.push("treasury address is missing or invalid");
  if (network.environment !== "mainnet") return problems;

  const audit = approval?.audit ?? {};
  if (!audit.auditor || !isUrl(audit.reportUrl, "https:")) problems.push("no published audit report");
  if (!audit.bytecodeHash || audit.bytecodeHash !== bytecodeHash) problems.push("this code is not the audited code");
  if (!approval?.treasury || approval.treasury.toLowerCase() !== treasury?.toLowerCase())
    problems.push("treasury is not the one the owner approved");
  if (!(await signedByOwner({ approval, network, treasury, bytecodeHash }))) problems.push("the owner has not signed the approval");
  return problems;
}

async function signedByOwner({ approval, network, treasury, bytecodeHash }) {
  if (!isAddress(approval?.ownerAddress ?? "") || !approval.signature) return false;
  try {
    return await verifyMessage({
      address: approval.ownerAddress,
      message: approvalText({ chainId: network.chainId, treasury, bytecodeHash }),
      signature: approval.signature,
    });
  } catch {
    return false;
  }
}

/** The chain object Wagmi and Viem expect. The app builds its chains from this, never by hand. */
export function toViemChain(network) {
  const { multicall3 } = network.externalContracts ?? {};
  return {
    id: network.chainId,
    name: network.name,
    nativeCurrency: network.nativeCurrency,
    rpcUrls: { default: { http: [network.rpcUrl], ...(network.webSocketUrl && { webSocket: [network.webSocketUrl] }) } },
    blockExplorers: { default: { name: "Explorer", url: network.explorerUrl } },
    contracts: multicall3 ? { multicall3: { address: multicall3 } } : {},
    testnet: network.environment !== "mainnet",
  };
}

/** What is wrong across all network files together. */
export function registryProblems(networks) {
  const seen = new Map();
  return Object.entries(networks).flatMap(([key, { chainId }]) => {
    if (chainId === null || chainId === undefined) return []; // not filled in yet
    const other = seen.get(chainId);
    seen.set(chainId, key);
    return other ? [`${key} and ${other} have the same chainId`] : [];
  });
}

/** The only calls a backup may answer. Fees, sending and finality always need the network's own RPC. */
export const BACKUP_METHODS = ["eth_chainId", "eth_blockNumber", "eth_call", "eth_getBalance", "eth_getCode", "eth_getTransactionReceipt", "eth_getTransactionByHash"];

/** Networks the app may offer: enabled, complete and with recorded contracts. */
export function appNetworks(networks, deployments) {
  const testnet = networks.testnet;
  return Object.entries(networks)
    .filter(([key, n]) => n.enabled && configProblems(n, testnet).length === 0 && deployments[key]?.current)
    .map(([key, n]) => ({ key, chain: toViemChain(n), backups: n.backupReadUrls ?? [], contracts: deployments[key].current.contracts }));
}
