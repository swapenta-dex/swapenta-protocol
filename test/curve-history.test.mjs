import { test } from "node:test";
import assert from "node:assert/strict";
import { encodeAbiParameters, encodeEventTopics, parseAbi } from "viem";
import { priceOf, quoteBuy, quoteSell } from "../lib/curve.mjs";
import { candles, capAtGoal, curveHistory, marketCap, poolPrice, poolTrades, priceAt } from "../lib/curve-history.mjs";

const Q = 10n ** 18n;
const [token, other, who] = ["0x1111111111111111111111111111111111115555", "0x2222222222222222222222222222222222225555", "0x3333333333333333333333333333333333333333"];
const abi = parseAbi([
  "event Created(address indexed token, address indexed creator, address pool, string name, string symbol, uint256 goal)",
  "event Bought(address indexed token, address indexed buyer, uint256 qmsPaid, uint256 fee, uint256 tokens)",
  "event Sold(address indexed token, address indexed seller, uint256 tokens, uint256 qmsReceived, uint256 fee)",
  "event Moved(address indexed token, address indexed pool, uint256 qms, uint256 tokens)",
]);
let n = 0;
const log = (eventName, time, values, of = token) => {
  const item = abi.find((x) => x.name === eventName);
  n++;
  return {
    topics: [...encodeEventTopics({ abi, eventName, args: { token: of, [item.inputs[1].name]: who } }), null],
    data: encodeAbiParameters(item.inputs.filter((i) => !i.indexed), values),
    blockNumber: `0x${n.toString(16)}`, timeStamp: `0x${time.toString(16)}`, logIndex: "0x1", transactionHash: `0x${n.toString(16).padStart(64, "0")}`,
  };
};
const launch = (time, of) => log("Created", time, [who, "Test", "TEST", 20n * Q], of);

/** A random run that follows the contract's arithmetic, and the state it should end in. */
function run(seed, trades) {
  let c = { goal: 20n * Q, reserve: 0n, sold: 0n };
  const logs = [launch(1_000)];
  const prices = [priceOf(c)];
  for (let i = 1; i <= trades; i++) {
    seed = (seed * 48_271) % 2_147_483_647;
    const sell = seed % 3 === 0 && c.sold > Q;
    if (sell) {
      const tokens = (c.sold * BigInt(1 + (seed % 90))) / 100n;
      const s = quoteSell(c, tokens);
      logs.push(log("Sold", 1_000 + i * 40, [tokens, s.qms, s.fee]));
      c = { ...c, reserve: c.reserve - s.qms - s.fee, sold: c.sold - tokens };
    } else {
      const b = quoteBuy(c, (Q * BigInt(1 + (seed % 200))) / 100n);
      if (b.moves) break;
      logs.push(log("Bought", 1_000 + i * 40, [b.cost, b.fee, b.tokens]));
      c = { ...c, reserve: c.reserve + b.cost - b.fee, sold: c.sold + b.tokens };
    }
    prices.push(priceOf(c));
  }
  return { logs, c, prices };
}

test("rebuilds the exact state and every price from the events alone", () => {
  for (let seed = 1; seed <= 200; seed++) {
    const { logs, c, prices } = run(seed, 30);
    const h = curveHistory(logs, token);
    assert.deepEqual(h.state, c);
    assert.deepEqual(h.points.map((p) => p.price), prices);
  }
});
test("order, repeats, other tokens and unknown events do not change it", () => {
  const { logs, c } = run(7, 20);
  const noise = [launch(5, other), log("Moved", 9_999, [Q, Q]), { ...logs[1], topics: ["0x" + "12".repeat(32)] }];
  assert.deepEqual(curveHistory([...logs, ...noise, ...logs].reverse(), token).state, c);
});
test("says nothing when the launch is missing", () => {
  assert.equal(curveHistory(run(3, 5).logs.slice(1), token), null);
  assert.equal(curveHistory([], token), null);
});
test("the price rises with each purchase and falls with each sale", () => {
  const { points } = curveHistory(run(11, 40).logs, token);
  points.slice(1).forEach((p, i) => assert.ok(p.side === "buy" ? p.price > points[i].price : p.price < points[i].price));
});
test("market cap starts at 6.25 QMS and the move comes at 100", () => {
  const start = marketCap(priceOf({ goal: 20n * Q, reserve: 0n, sold: 0n }));
  assert.ok(Math.abs(start - 6.25) < 1e-9);
  assert.ok(Math.abs(capAtGoal(20n * Q) - 100) < 1e-9);
});
test("candles join up and keep the extremes", () => {
  const p = (time, price) => ({ time, price });
  assert.deepEqual(candles([p(10, 1), p(20, 3), p(50, 2), p(200, 5), p(210, 4)], 60), [
    { time: 0, open: 1, high: 3, low: 1, close: 2 },
    { time: 180, open: 2, high: 5, low: 2, close: 4 },
  ]);
  const { points } = curveHistory(run(5, 40).logs, token);
  for (const seconds of [60, 300, 900, 3_600, 86_400]) {
    const list = candles(points, seconds);
    assert.equal(list.at(-1).close, points.at(-1).price);
    assert.equal(Math.max(...list.map((c) => c.high)), Math.max(...points.map((x) => x.price)));
    list.slice(1).forEach((c, i) => assert.ok(c.time > list[i].time && c.open === list[i].close && c.low <= c.open && c.high >= c.close));
  }
});
test("the price at a moment is the one the last trade left", () => {
  const points = [{ time: 10, price: 1 }, { time: 20, price: 2 }];
  assert.deepEqual([9, 10, 19, 20, 99].map((t) => priceAt(points, t)), [null, 1, 1, 2, 2]);
});

const pairAbi = parseAbi([
  "event Sync(uint112 reserve0, uint112 reserve1)",
  "event Swap(address indexed sender, address indexed to, address indexed tokenIn, uint256 amountIn, uint256 amountOut, uint256 protocolFee)",
  "event Mint(address indexed sender, address indexed to, uint256 amount0, uint256 amount1, uint256 liquidity)",
]);
const poolLog = (eventName, block, index, values, tokenIn) => {
  const item = pairAbi.find((x) => x.name === eventName);
  return {
    topics: encodeEventTopics({ abi: pairAbi, eventName, args: eventName === "Swap" ? { sender: who, to: who, tokenIn } : eventName === "Mint" ? { sender: who, to: who } : undefined }),
    data: encodeAbiParameters(item.inputs.filter((i) => !i.indexed), values),
    blockNumber: `0x${block.toString(16)}`, timeStamp: `0x${(block * 10).toString(16)}`, logIndex: `0x${index.toString(16)}`, transactionHash: `0x${block.toString(16).padStart(64, "0")}`,
  };
};
test("after the move, the pool carries the price on, and a sale there lowers it", () => {
  const qms = "0x9450eDe6d8b44133db530873928168421996fBCF";
  for (const first of [true, false]) {
    const order = (t, q) => (first ? [t, q] : [q, t]);
    let [t, q] = [200_000_000n * Q, 20n * Q];
    const logs = [poolLog("Sync", 1, 0, order(t, q)), poolLog("Mint", 1, 1, [...order(t, q), 1n])];
    const sold = 50_000_000n * Q;
    const got = (q * sold * 9_970n) / (t * 10_000n + sold * 9_970n);
    [t, q] = [t + sold - (sold * 5n) / 10_000n, q - got];
    logs.push(poolLog("Sync", 2, 0, order(t, q)), poolLog("Swap", 2, 1, [sold, got, (sold * 5n) / 10_000n], token));
    const paid = 3n * Q;
    const bought = (t * paid * 9_970n) / (q * 10_000n + paid * 9_970n);
    [t, q] = [t - bought, q + paid - (paid * 5n) / 10_000n];
    logs.push(poolLog("Sync", 3, 0, order(t, q)), poolLog("Swap", 3, 1, [paid, bought, (paid * 5n) / 10_000n], qms));
    const [sale, purchase] = poolTrades([...logs, ...logs].reverse(), token, first);
    assert.deepEqual([sale.side, sale.qms, sale.tokens, purchase.side, purchase.qms, purchase.tokens], ["sell", got, sold, "buy", paid, bought]);
    assert.ok(sale.price < 1e-7 && purchase.price > sale.price);
    assert.equal(purchase.price, poolPrice(order(t, q), first));
    assert.ok(Math.abs(purchase.price / (Number(q) / Number(t)) - 1) < 1e-12);
  }
});
test("the curve's history names the pool only after the move, and nothing after it counts", () => {
  const { logs, c } = run(9, 10);
  assert.equal(curveHistory(logs, token).pool, null);
  const moved = curveHistory([...logs, log("Moved", 9_000, [Q, Q])], token);
  assert.equal(moved.pool.toLowerCase(), who);
  assert.deepEqual(moved.state, c);
});
