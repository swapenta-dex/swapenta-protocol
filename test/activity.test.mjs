import { test } from "node:test";
import assert from "node:assert/strict";
import { encodeAbiParameters, encodeEventTopics, numberToHex, parseAbi } from "viem";
import { dailyVolume, decodeLogs, pricesIn, summarize, totals } from "../lib/activity.mjs";

const abi = parseAbi(["event Swap(address indexed sender, address indexed to, address indexed tokenIn, uint256 amountIn, uint256 amountOut, uint256 protocolFee)"]);
const addr = (n) => "0x" + n.toString(16).padStart(40, "0");
const [USD, BTC, QMS, X] = [1, 2, 3, 4].map(addr);
const decimals = { [USD]: 6, [BTC]: 8, [QMS]: 18, [X]: 18 };
const pools = [
  { address: addr(11), token0: USD, token1: BTC, reserve0: 1_000_000n * 10n ** 6n, reserve1: 10n * 10n ** 8n },
  { address: addr(12), token0: USD, token1: QMS, reserve0: 500n * 10n ** 6n, reserve1: 5n * 10n ** 18n },
];
const log = (pool, tokenIn, amountIn, amountOut, { time = 1_000_000, hash = "0xa", index = 0 } = {}) => ({
  address: pool, blockNumber: "0x10", timeStamp: numberToHex(time), logIndex: numberToHex(index), transactionHash: hash,
  topics: [...encodeEventTopics({ abi, eventName: "Swap", args: { sender: addr(9), to: addr(9), tokenIn } }), null],
  data: encodeAbiParameters([{ type: "uint256" }, { type: "uint256" }, { type: "uint256" }], [amountIn, amountOut, amountIn / 2_000n]),
});
const prices = pricesIn(USD, pools, decimals);

test("prices follow reserves and skip unreachable tokens", () => {
  assert.equal(prices[BTC], 100_000);
  assert.equal(prices[QMS], 100);
  assert.equal(prices[X], undefined);
});
test("a swap over two pools reads as one trade but counts in both pools' volume", () => {
  const entries = decodeLogs([log(addr(12), USD, 100n * 10n ** 6n, 1n, { index: 4 }), log(addr(11), BTC, 100_000n, 100n * 10n ** 6n, { index: 2 })], pools);
  assert.deepEqual(summarize(entries), { kind: "swap", parts: [{ token: BTC, amount: 100_000n }, { token: QMS, amount: 1n }] });
  const t = totals(entries, 1_000_100, prices, decimals);
  assert.equal(t.trades, 1);
  assert.equal(t.volume, 200);
});
test("overlapping pages, foreign pools and unknown events are ignored", () => {
  const one = log(addr(11), USD, 5n, 1n);
  assert.equal(decodeLogs([one, one, log(addr(99), USD, 5n, 1n), { ...one, topics: ["0x" + "11".repeat(32)], logIndex: "0x9" }], pools).length, 1);
});
test("daily volume keeps empty days and drops older ones", () => {
  const now = 100 * 86_400 + 50;
  const entries = decodeLogs([
    log(addr(11), USD, 7_000_000n, 1n, { time: now, hash: "0x1" }),
    log(addr(11), USD, 3_000_000n, 1n, { time: now - 2 * 86_400, hash: "0x2" }),
    log(addr(11), USD, 9_000_000n, 1n, { time: now - 30 * 86_400, hash: "0x3" }),
  ], pools);
  const rows = dailyVolume(entries, now, 5, prices, decimals);
  assert.deepEqual(rows.map((r) => r.volume), [0, 0, 3, 0, 7]);
  assert.equal(totals(entries, now, prices, decimals).volumeDay, 7);
});
