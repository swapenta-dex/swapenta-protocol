import { formatEther, numberToHex } from "viem";
import { confirmTokenTool, deploy, nextTokenTool } from "../lib/deploy.mjs";

const { bundle, testnet, approval } = JSON.parse(document.getElementById("data").textContent);
const { network, treasury, bytecodeHash } = bundle;
const $ = (id) => document.getElementById(id);
const tools = bundle.kind === "tools";
const names = tools ? ["TestReferencePrice", "SwapentaCurve", "SwapentaTokenPictures"] : network.wrappedNative ? ["SwapentaFactory", "SwapentaRouter"] : ["SwapentaFactory", "WQMS", "SwapentaRouter"];
const labels = { waiting: "Waiting for the network", signing: "Confirm in wallet", done: "Deployed" };
const storageKey = `swapenta-deploy:${network.chainId}:${bytecodeHash}:${treasury ?? `${bundle.goalUsd}:${bundle.testUsd}`}`;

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
if (tools) {
  $("title").textContent = "Deploy the bonding curve";
  $("intro").textContent = "Three transactions, signed one at a time. The page shows each one before you sign, and stops after each one. They add three new contracts and change nothing that is already deployed. This page never asks for a recovery phrase or private key.";
  $("treasury").parentElement.remove();
  const dollars = (n) => `$${Number(formatEther(BigInt(n))).toLocaleString("en-US")}`;
  const goal = formatEther((BigInt(bundle.goalUsd) * 10n ** 18n) / BigInt(bundle.testUsd));
  $("price").textContent = `${dollars(bundle.testUsd)} for 1 test QMS. A made-up number for testing, not a market price.`;
  $("goal").textContent = `${goal} test QMS. It is counted as ${dollars(bundle.goalUsd)} only by the made-up price. That is a calculation, not a real value.`;
  $("uses").textContent = `Factory\n${bundle.factory}\nWQMS\n${bundle.wqms}\nToken Creator\n${bundle.creatorV1}`;
  $("settings").hidden = false;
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
  const deployment = await deploy({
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

// The bonding curve: one transaction for each visit to the wallet. Nothing is sent until its details were on the screen.
const made = () => (state.contracts ??= {});
const wasSent = () => names.find((name) => state.sent[name] && !made()[name]);
let shown;

function showStage() {
  const done = names.filter((name) => made()[name]);
  for (const name of done) step(name, "done", `${made()[name]}\nTransaction ${state.sent[name]}`);
  $("next").hidden = true;
  shown = null;
  if (!done.length) return;
  const all = done.length === names.length;
  $("output").value = JSON.stringify({ chainId: network.chainId, bytecodeHash, contracts: made(), transactions: Object.fromEntries(done.map((name) => [name, state.sent[name]])) }, null, 2);
  $("result").hidden = false;
  $("action").hidden = all;
  $("action").textContent = `Show ${done.length + 1} of ${names.length}: ${names[done.length]}`;
  say(all ? `All three are deployed and verified on ${network.name}.` : `${done.at(-1)} is deployed and checked. Nothing else was sent.`, "ok");
}

async function finishSent(provider) {
  const name = wasSent();
  step(name, "waiting", state.sent[name]);
  made()[name] = await confirmTokenTool({ provider, bundle, contracts: made(), name, hash: state.sent[name] });
  save();
  showStage();
}

async function toolsTap(provider) {
  if (wasSent()) return finishSent(provider); // a reload lost the wait, not the transaction
  const next = await nextTokenTool({ provider, from: account, bundle, contracts: made() });
  if (!next) return showStage();
  if (shown !== next.name) {
    const rows = {
      Contract: `${next.name}, ${next.number} of ${next.of}`,
      Type: "Creates a new contract. It has no recipient.",
      Value: `0 ${network.nativeCurrency.symbol}`,
      "Address it will get": next.address,
      "Gas expected": `${next.gas.toLocaleString("en-US")}, limit ${next.limit.toLocaleString("en-US")}`,
      "Network fee, about": `${Number(formatEther(next.cost)).toFixed(8)} test ${network.nativeCurrency.symbol}`,
      "Account's transaction number": String(next.nonce),
    };
    $("details").replaceChildren(...Object.entries(rows).map(([name, value]) => {
      const row = document.createElement("div");
      row.append(Object.assign(document.createElement("dt"), { textContent: name }), Object.assign(document.createElement("dd"), { textContent: value }));
      return row;
    }));
    $("next").hidden = false;
    $("action").textContent = `Sign ${next.number} of ${next.of}: ${next.name}`;
    shown = next.name;
    return say("Nothing has been sent. Read the details above first.");
  }
  step(next.name, "signing");
  say("Compare with your wallet, then confirm there.");
  state.sent[next.name] = await provider.request({ method: "eth_sendTransaction", params: [next.transaction] });
  save();
  await finishSent(provider);
}

$("action").addEventListener("click", async () => {
  const provider = window.ethereum;
  if (!provider) return say("No wallet found. Open this page in the browser inside the MetaMask app.", "error");
  $("action").disabled = true;
  say("");
  try {
    await connect(provider); // repeated before deploying, since the account can change
    if (tools) await toolsTap(provider);
    else if ($("action").dataset.ready) await run(provider);
    else {
      $("action").dataset.ready = "1";
      $("action").textContent = Object.keys(state.sent).length ? "Continue deployment" : "Deploy";
      say("Connected. Check the treasury address above before you continue.");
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
if (tools) showStage();
