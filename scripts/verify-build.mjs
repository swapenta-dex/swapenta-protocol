// Compares the contracts on QMS Testnet with deployments/build-info/testnet.json. It only reads: it has no key, signs nothing and writes no file.
// Needs no compiler. Usage: node scripts/verify-build.mjs
// Any difference is a MISMATCH. Something that could not be read is NOT CHECKED, which is not a pass either.
import {
  concat, createPublicClient, encodeAbiParameters, getAddress, getContractAddress, http, isAddressEqual, keccak256, numberToHex, pad,
  parseAbi, parseAbiParameters, parseEther, size, slice, stringToHex, toHex,
} from "viem";
import { readJson } from "./project.mjs";

const word = (value) => pad(typeof value === "string" ? value : numberToHex(value), { size: 32 }).toLowerCase();

/**
 * Compares runtime code with the fingerprint. The places of constructor values are set to zero first, as in the build, and the values
 * taken out are then compared with `expected`. None is skipped: a right program with a wrong value inside is a mismatch.
 */
export function runtimeProblems(code, info, expected) {
  if (!code || code === "0x") return ["no code at this address"];
  if (size(code) !== info.runtimeBytes) return [`the code has ${size(code)} bytes instead of ${info.runtimeBytes}`];
  const problems = [];
  const bytes = Buffer.from(code.slice(2), "hex");
  const values = info.immutables.map((places) => {
    const found = new Set(places.map(({ start, length }) => word(`0x${bytes.subarray(start, start + length).toString("hex")}`)));
    if (found.size !== 1) problems.push(`one constructor value differs between its places: ${[...found].join(", ")}`);
    return [...found][0];
  });
  for (const { start, length } of info.immutables.flat()) bytes.fill(0, start, start + length);
  if (keccak256(bytes) !== info.runtimeBytecodeHash) problems.push("the runtime code differs");
  const [left, right] = [values, expected.map(word)].map((list) => [...list].sort());
  if (left.join() !== right.join()) {
    const without = (list, other) => list.filter((value) => !other.includes(value)).join(", ") || "nothing else";
    problems.push(`the constructor values differ: found ${without(left, right)}, expected ${without(right, left)}`);
  }
  return problems;
}

/** Compares creation code with the fingerprint. The encoded constructor arguments must be exactly the expected ones. */
export function creationProblems(input, info, args) {
  const end = size(input) - size(args);
  if (end <= 0) return ["the creation code is too short"];
  const problems = [];
  if (size(args) && slice(input, end).toLowerCase() !== args.toLowerCase()) problems.push("the constructor arguments differ");
  if (keccak256(slice(input, 0, end)) !== info.creationBytecodeHash) problems.push("the creation code differs");
  return problems;
}

/** The ten values that OpenZeppelin's permit and the pair itself fix in a pool's code. */
export function pairValues({ pair, factory, token0, token1, chainId }) {
  // As in OpenZeppelin's ShortStrings: the text from the left, and its length in the last byte.
  const short = (text) => toHex(Buffer.concat([Buffer.from(text), Buffer.alloc(31 - text.length), Buffer.from([text.length])]));
  const [name, version] = ["Swapenta LP", "1"];
  const hash = (text) => keccak256(stringToHex(text));
  const type = hash("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");
  const domain = keccak256(encodeAbiParameters(parseAbiParameters("bytes32, bytes32, bytes32, uint256, address"), [type, hash(name), hash(version), BigInt(chainId), pair]));
  return [factory, token0, token1, domain, chainId, pair, hash(name), hash(version), short(name), short(version)];
}

const abi = parseAbi([
  "function allPairsLength() view returns (uint256)", "function allPairs(uint256) view returns (address)", "function getPair(address, address) view returns (address)",
  "function token0() view returns (address)", "function token1() view returns (address)", "function isCreated(address) view returns (bool)",
]);

async function main() {
  const network = await readJson("config/networks/testnet.json");
  const { contracts: info } = await readJson("deployments/build-info/testnet.json");
  const { treasury, contracts: at, transactions } = (await readJson("deployments/testnet.json")).current;
  const { kit, tokens } = await readJson("config/tokens/testnet.json");
  const { goalUsd, testUsdPerQms } = (await readJson("config/launch.json")).testnet;
  const client = createPublicClient({ transport: http(network.rpcUrl, { retryCount: 6, timeout: 20_000 }) });
  if ((await client.getChainId()) !== network.chainId) throw new Error("The RPC belongs to another network");
  const blockNumber = await client.getBlockNumber();
  const read = (address, functionName, args = []) => client.readContract({ address, abi, functionName, args, blockNumber });
  const old = (symbol) => tokens.find((t) => t.symbol === symbol && t.market === "old");

  const count = { PASS: 0, MISMATCH: 0, "NOT CHECKED": 0 };
  const report = (label, address, problems, missing = []) => {
    const result = problems.length ? "MISMATCH" : missing.length ? "NOT CHECKED" : "PASS";
    count[result]++;
    console.log(`${result}  ${label} at ${address}${[...problems, ...missing].map((p) => `\n  - ${p}`).join("")}`);
  };

  /** The same address as the explorer stores it. It must be the code that the network gave. */
  async function explorer(address, code) {
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const res = await fetch(`${network.explorerUrl}/api/v2/smart-contracts/${address}`, { signal: AbortSignal.timeout(20_000) });
        if (res.status === 404) return { missing: "QMSScan does not list this contract, so only the network's copy was compared" };
        const stored = res.ok && (await res.json()).deployed_bytecode;
        if (stored) return stored.toLowerCase() === code.toLowerCase() ? {} : { problem: "QMSScan shows other code than the network" };
      } catch { /* try again */ }
      await new Promise((resolve) => setTimeout(resolve, 2_000));
    }
    return { missing: "QMSScan did not answer, so only the network's copy was compared" };
  }

  async function check({ label, name, address, values = [], creation = async () => [] }) {
    const code = (await client.getCode({ address, blockNumber })) ?? "0x";
    const problems = [...runtimeProblems(code, info[name], values), ...(await creation())];
    const { problem, missing } = await explorer(address, code);
    report(label ?? name, address, problem ? [...problems, problem] : problems, missing ? [missing] : []);
  }

  /** The recorded transaction must have made this contract, from the recorded creation code. */
  const deployedBy = (name, types, args) => async () => {
    const hash = transactions[name];
    const [tx, receipt] = await Promise.all([client.getTransaction({ hash }), client.getTransactionReceipt({ hash })]);
    const made = receipt.status === "success" && receipt.contractAddress && isAddressEqual(receipt.contractAddress, at[name]);
    return [
      ...(made ? [] : ["the recorded transaction did not make this contract"]),
      ...(isAddressEqual(tx.from, network.deployer) ? [] : [`it was sent by ${tx.from}`]),
      ...creationProblems(tx.input, info[name], types ? encodeAbiParameters(parseAbiParameters(types), args) : "0x"),
    ];
  };
  /** A CREATE2 address is a hash of the creation code, so the address itself proves which code made it. */
  const derived = (name, address, from, salt, args) => async () => {
    const initCode = await creationCode(name, address, args);
    if (!initCode) return ["the creation code was not found"];
    const made = getContractAddress({ opcode: "CREATE2", from, salt, bytecode: initCode });
    return [...(isAddressEqual(made, address) ? [] : ["the address does not follow from the creation code"]), ...creationProblems(initCode, info[name], args)];
  };
  // The factory's own creation code contains the pair's. It is cut out at the place where its hash matches the fingerprint.
  const factoryInput = (await client.getTransaction({ hash: transactions.SwapentaFactory })).input;
  const found = {};
  async function creationCode(name, address, args) {
    if (name === "TestTokenKit") return slice(kit.data, 32);
    found[name] ??= cutOut(factoryInput, info[name]);
    return found[name] && concat([found[name], args]);
  }

  console.log(`${network.name}, block ${blockNumber}\n`);
  const usd = parseEther(testUsdPerQms), goal = parseEther(goalUsd);
  await check({ name: "SwapentaFactory", address: at.SwapentaFactory, creation: deployedBy("SwapentaFactory", "address", [treasury]) });
  await check({ name: "WQMS", address: at.WQMS, creation: deployedBy("WQMS") });
  await check({ name: "SwapentaRouter", address: at.SwapentaRouter, values: [at.SwapentaFactory, at.WQMS], creation: deployedBy("SwapentaRouter", "address, address", [at.SwapentaFactory, at.WQMS]) });
  await check({ name: "SwapentaTokenCreator", address: at.SwapentaTokenCreator, creation: deployedBy("SwapentaTokenCreator") });
  await check({ name: "TestReferencePrice", address: at.TestReferencePrice, values: [usd], creation: deployedBy("TestReferencePrice", "uint256", [usd]) });
  const curve = [at.SwapentaFactory, at.WQMS, at.TestReferencePrice, goal];
  await check({ name: "SwapentaCurve", address: at.SwapentaCurve, values: curve, creation: deployedBy("SwapentaCurve", "address, address, address, uint256", curve) });
  const pictures = [at.SwapentaTokenCreator, at.SwapentaCurve];
  await check({ name: "SwapentaTokenPictures", address: at.SwapentaTokenPictures, values: pictures, creation: deployedBy("SwapentaTokenPictures", "address, address", pictures) });

  const made = ["tUSD", "tUSDC", "tBTC", "tETH", "tUSDT"].map(old);
  const kitArgs = encodeAbiParameters(parseAbiParameters("address, address"), [kit.owner, at.SwapentaRouter]);
  await check({ name: "TestTokenKit", address: kit.address, values: [kit.owner, at.SwapentaRouter, ...made.map((t) => t.address)], creation: derived("TestTokenKit", kit.address, kit.deployer, slice(kit.data, 0, 32), kitArgs) });
  for (const token of made) await check({ label: token.symbol, name: "TestToken", address: token.address, values: [kit.address, token.decimals] });

  const pairs = Number(await read(at.SwapentaFactory, "allPairsLength"));
  const users = new Map();
  for (let i = 0; i < pairs; i++) {
    const pair = await read(at.SwapentaFactory, "allPairs", [BigInt(i)]);
    const [token0, token1] = [await read(pair, "token0"), await read(pair, "token1")];
    const args = encodeAbiParameters(parseAbiParameters("address, address"), [token0, token1]);
    await check({ label: `pool ${i + 1} of ${pairs}`, name: "SwapentaPair", address: pair, values: pairValues({ pair, factory: at.SwapentaFactory, token0, token1, chainId: network.chainId }), creation: derived("SwapentaPair", pair, at.SwapentaFactory, keccak256(args), args) });
    for (const token of [token0, token1]) {
      if (await read(at.SwapentaCurve, "isCreated", [token])) users.set(getAddress(token), "LaunchToken");
      else if (await read(at.SwapentaTokenCreator, "isCreated", [token])) users.set(getAddress(token), "CreatedToken");
    }
  }
  for (const [token, name] of users) await check({ label: `${name} made by a user`, name, address: token, values: name === "LaunchToken" ? [at.SwapentaCurve, at.SwapentaFactory, at.WQMS] : [] });

  console.log(`\n${count.PASS} PASS, ${count.MISMATCH} MISMATCH, ${count["NOT CHECKED"]} NOT CHECKED`);
  console.log("User tokens are found through their pools. One made by the first Token Creator without a pool is not in this list.");
  return count.MISMATCH ? 1 : count["NOT CHECKED"] ? 2 : 0;
}

/** Finds a contract's creation code inside the code of the contract that creates it. Undefined when it is not there. */
export function cutOut(container, { creationBytecodeHash, creationBytes }) {
  const hex = container.slice(2);
  // Solidity starts a contract by setting the free memory pointer: PUSH1 or PUSH2, then PUSH1 0x40, MSTORE.
  for (const match of hex.matchAll(/(?=(?:60..|61....)604052)/g)) {
    if (match.index % 2) continue;
    const code = `0x${hex.slice(match.index, match.index + creationBytes * 2)}`;
    if (size(code) === creationBytes && keccak256(code) === creationBytecodeHash) return code;
  }
}

if (process.argv[1]?.endsWith("verify-build.mjs")) process.exit(await main());
