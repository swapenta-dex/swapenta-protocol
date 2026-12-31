import { formatEther, numberToHex } from "viem";
import { deploy, deployCreator } from "../lib/deploy.mjs";

const { bundle, testnet, approval } = JSON.parse(document.getElementById("data").textContent);
const { network, treasury, bytecodeHash } = bundle;
const $ = (id) => document.getElementById(id);
const creator = bundle.kind === "creator";
const names = creator ? ["SwapentaTokenCreator"] : network.wrappedNative ? ["SwapentaFactory", "SwapentaRouter"] : ["SwapentaFactory", "WQMS", "SwapentaRouter"];
const labels = { waiting: "Waiting for the network", signing: "Confirm in wallet", done: "Deployed" };
const storageKey = `swapenta-deploy:${network.chainId}:${bytecodeHash}:${treasury ?? "creator"}`;

let account;
let state = load();

function load() {
  try {
    return JSON.parse(localStorage.getItem(storageKey)) ?? { sent: {} };
  } catch {
    return { sent: {} };
  }
}
function save() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state));
  } catch {
    say("This browser cannot save progress. Do not close or reload the page until it finishes.");
  }
}
function say(text, kind = "") {
  $("message").textContent = text;
  $("message").dataset.kind = kind;
}
function step(name, status, detail = "") {
  const item = $(`step-${name}`);
  item.dataset.state = status;
  item.querySelector("span").textContent = labels[status] ?? "Not started";
  item.querySelector("div").textContent = detail;
}
function showResult(deployment) {
  for (const name of names) step(name, "done", deployment.contracts[name]);
  $("output").value = JSON.stringify(deployment, null, 2);
  $("result").hidden = false;
  $("action").hidden = true;
  say(`Deployed and verified on ${network.name}.`, "ok");
}

$("network").textContent = `${network.name} (chain ${network.chainId})`;
$("deployer").textContent = network.deployer;
if (creator) {
  $("title").textContent = "Deploy Token Creator";
  $("intro").textContent = "One transaction, confirmed in your wallet. It adds one new contract and changes nothing that is already deployed. This page never asks for a recovery phrase or private key.";
  $("treasury").parentElement.remove();
} else $("treasury").textContent = treasury;
for (const name of names) {
  const item = document.createElement("li");
  item.id = `step-${name}`;
  const title = document.createElement("b");
  title.textContent = name;
  item.append(document.createElement("span"), title, Object.assign(document.createElement("div"), { className: "dim mono" }));
  $("steps").append(item);
  step(name, state.sent[name] ? "waiting" : "", state.sent[name]);
}

async function connect(provider) {
  [account] = await provider.request({ method: "eth_requestAccounts" });
  if (account?.toLowerCase() !== network.deployer.toLowerCase())
    throw new Error(`Switch to the Deployer account in your wallet, then try again. Connected now: ${account}`);

  const chainId = numberToHex(network.chainId);
  if (Number(await provider.request({ method: "eth_chainId" })) !== network.chainId) {
    try {
      await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
    } catch (error) {
      if (error.code === 4001) throw error;
      await provider.request({
        method: "wallet_addEthereumChain",
        params: [{ chainId, chainName: network.name, nativeCurrency: network.nativeCurrency, rpcUrls: [network.rpcUrl], blockExplorerUrls: [network.explorerUrl] }],
      });
    }
  }
  await accessOnThisNetwork(provider);
  const balance = BigInt(await provider.request({ method: "eth_getBalance", params: [account, "latest"] }));
  $("balance").textContent = `${formatEther(balance)} ${network.nativeCurrency.symbol}`;
  if (balance === 0n && !Object.keys(state.sent).length) throw new Error("The Deployer account has no test QMS yet. Use the faucet first.");
}

/**
 * MetaMask grants accounts per network. A network added after connecting can end up without any, and sending then fails
 * with "must provide an Ethereum address". Asking for the account and the network together avoids that.
 */
async function accessOnThisNetwork(provider) {
  if (state.access) return;
  try {
    await provider.request({
      method: "wallet_requestPermissions",
      params: [{
        eth_accounts: {},
        "endowment:permitted-chains": { caveats: [{ type: "restrictNetworkSwitching", value: [numberToHex(network.chainId)] }] },
      }],
    });
  } catch (error) {
    if (error.code === 4001) throw error;
    return; // wallets without this method do not limit accounts by network
  }
  const [granted] = await provider.request({ method: "eth_accounts" });
  if (granted?.toLowerCase() !== network.deployer.toLowerCase())
    throw new Error("Choose the Deployer account in the wallet request, then try again.");
  state.access = true;
  save();
}

async function run(provider) {
  const deployment = await (creator ? deployCreator : deploy)({
    provider, from: account, bundle, testnet, approval, sent: state.sent,
    onStep: ({ name, status, hash, address }) => {
      if (status === "waiting") {
        state.sent[name] = hash;
        save();
      }
      step(name, status, address ?? hash);
      say(status === "signing" ? "Check the network in your wallet, then confirm." : "");
    },
  });
  state.deployment = deployment;
  save();
  showResult(deployment);
}

$("action").addEventListener("click", async () => {
  const provider = window.ethereum;
  if (!provider) return say("No wallet found. Open this page in the browser inside the MetaMask app.", "error");
  $("action").disabled = true;
  say("");
  try {
    await connect(provider); // repeated before deploying, since the account can change
    if ($("action").dataset.ready) await run(provider);
    else {
      $("action").dataset.ready = "1";
      $("action").textContent = Object.keys(state.sent).length ? "Continue deployment" : "Deploy";
      say(creator ? "Connected. Nothing has been sent yet." : "Connected. Check the treasury address above before you continue.");
    }
  } catch (error) {
    if (error.failedContract) {
      delete state.sent[error.failedContract]; // a reverted transaction can be retried
      save();
    }
    if (error.code === -32602) {
      delete state.access; // ask for access again on the next try
      save();
    }
    for (const name of names) if ($(`step-${name}`).dataset.state === "signing") step(name, "");
    say(error.code === 4001 ? "You rejected the request in the wallet. Nothing was sent for that step." : error.message, "error");
  } finally {
    $("action").disabled = false;
  }
});

$("copy").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText($("output").value);
    $("copy").textContent = "Copied";
  } catch {
    $("output").select();
    say("Select the text above and copy it.");
  }
});

if (state.deployment) showResult(state.deployment);
