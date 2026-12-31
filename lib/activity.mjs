// Turns raw pool logs into trades, totals and plain sentences. No network access here.
import { decodeEventLog, parseAbi } from "viem";

const events = parseAbi([
  "event Mint(address indexed sender, address indexed to, uint256 amount0, uint256 amount1, uint256 liquidity)",
  "event Burn(address indexed sender, address indexed to, uint256 amount0, uint256 amount1, uint256 liquidity)",
  "event Swap(address indexed sender, address indexed to, address indexed tokenIn, uint256 amountIn, uint256 amountOut, uint256 protocolFee)",
  "event ProtocolFeeCollected(address indexed token, address indexed treasury, uint256 amount)",
]);
const low = (a) => a.toLowerCase();

/** Known pool events, oldest first. Anything else in the logs is ignored. */
export function decodeLogs(logs, pools) {
  const byAddress = new Map(pools.map((p) => [low(p.address), p]));
  const out = new Map();
  for (const log of logs) {
    const pool = byAddress.get(low(log.address));
    if (!pool) continue;
    let event;
    try {
      event = decodeEventLog({ abi: events, data: log.data, topics: log.topics.filter(Boolean) });
    } catch {
      continue;
    }
    const base = { type: event.eventName, pool, block: Number(log.blockNumber), time: Number(log.timeStamp), index: Number(log.logIndex), hash: log.transactionHash };
    const a = event.args;
    const entry =
      event.eventName === "Swap"
        ? { ...base, tokenIn: low(a.tokenIn), tokenOut: low(low(a.tokenIn) === low(pool.token0) ? pool.token1 : pool.token0), amountIn: a.amountIn, amountOut: a.amountOut, fee: a.protocolFee }
        : event.eventName === "ProtocolFeeCollected"
          ? { ...base, token: low(a.token), amount: a.amount }
          : { ...base, amount0: a.amount0, amount1: a.amount1 };
    out.set(`${base.hash}:${base.index}`, entry); // pages can overlap by a block
  }
  return [...out.values()].sort((x, y) => x.block - y.block || x.index - y.index);
}

/**
 * Price of one whole token in the unit token, from pool reserves. Display only: these can be moved by a single trade.
 * Tokens without a path to the unit are left out. So are pools with less than `least` of value on the other side: a pool
 * that was emptied keeps a few locked units, whose ratio means nothing.
 */
export function pricesIn(unit, pools, decimals, least = 0) {
  const price = { [low(unit)]: 1 };
  const size = (amount, token) => Number(amount) / 10 ** decimals[low(token)];
  for (let round = 0; round < 3; round++) {
    const deepest = {};
    for (const p of pools) {
      for (const [token, own, other, theirs] of [[p.token0, p.reserve0, p.token1, p.reserve1], [p.token1, p.reserve1, p.token0, p.reserve0]]) {
        const [t, o] = [low(token), low(other)];
        if (price[t] !== undefined || price[o] === undefined || own === 0n) continue;
        const depth = size(theirs, other) * price[o];
        if (depth < least) continue;
        if (!deepest[t] || depth > deepest[t].depth) deepest[t] = { depth, value: depth / size(own, token) };
      }
    }
    for (const [t, { value }] of Object.entries(deepest)) price[t] = value;
  }
  return price;
}

/** Value of an amount in the unit token, or 0 when it has no price. */
export const valueOf = (amount, token, prices, decimals) => (Number(amount) / 10 ** decimals[low(token)]) * (prices[low(token)] ?? 0);

export function totals(entries, now, prices, decimals) {
  const swaps = entries.filter((e) => e.type === "Swap");
  const volume = (list) => list.reduce((sum, e) => sum + valueOf(e.amountIn, e.tokenIn, prices, decimals), 0);
  const day = swaps.filter((e) => e.time > now - 86_400);
  return { volume: volume(swaps), volumeDay: volume(day), trades: new Set(swaps.map((e) => e.hash)).size, tradesDay: new Set(day.map((e) => e.hash)).size };
}

/** Volume per UTC day, oldest first, with empty days kept. */
export function dailyVolume(entries, now, days, prices, decimals) {
  const today = Math.floor(now / 86_400);
  const rows = Array.from({ length: days }, (_, i) => ({ day: (today - days + 1 + i) * 86_400, volume: 0, trades: 0 }));
  const seen = new Set();
  for (const e of entries) {
    const row = e.type === "Swap" && rows[Math.floor(e.time / 86_400) - today + days - 1];
    if (!row) continue;
    row.volume += valueOf(e.amountIn, e.tokenIn, prices, decimals);
    if (!seen.has(e.hash)) row.trades++;
    seen.add(e.hash);
  }
  return rows;
}

/** One transaction's events as { kind, parts }, where parts are token amounts. A multi-pool swap reads as one trade. */
export function summarize(entries) {
  const swaps = entries.filter((e) => e.type === "Swap");
  if (swaps.length) {
    const [first, last] = [swaps[0], swaps[swaps.length - 1]];
    return { kind: "swap", parts: [{ token: first.tokenIn, amount: first.amountIn }, { token: last.tokenOut, amount: last.amountOut }] };
  }
  const both = (e) => [{ token: low(e.pool.token0), amount: e.amount0 }, { token: low(e.pool.token1), amount: e.amount1 }];
  const mints = entries.filter((e) => e.type === "Mint");
  if (mints.length === 1) return { kind: "add", parts: both(mints[0]) };
  const burn = entries.find((e) => e.type === "Burn");
  if (burn) return { kind: "remove", parts: both(burn) };
  return null;
}
