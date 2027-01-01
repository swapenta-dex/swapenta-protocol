// The price of a token over time, first on its curve and then in its pool, rebuilt from their own events. No network access here.
import { decodeEventLog, parseAbi } from "viem";
import { priceOf, SUPPLY } from "./curve.mjs";

const events = parseAbi([
  "event Created(address indexed token, address indexed creator, address pool, string name, string symbol, uint256 goal)",
  "event Bought(address indexed token, address indexed buyer, uint256 qmsPaid, uint256 fee, uint256 tokens)",
  "event Sold(address indexed token, address indexed seller, uint256 tokens, uint256 qmsReceived, uint256 fee)",
  "event Moved(address indexed token, address indexed pool, uint256 qms, uint256 tokens)",
]);
const poolEvents = parseAbi([
  "event Sync(uint112 reserve0, uint112 reserve1)",
  "event Swap(address indexed sender, address indexed to, address indexed tokenIn, uint256 amountIn, uint256 amountOut, uint256 protocolFee)",
]);
const WHOLE = Number(SUPPLY / 10n ** 18n);

/** What all tokens together would cost at one token's price. Only a size to compare with: nobody could sell them all at it. */
export const marketCap = (price) => price * WHOLE;
/** The market cap at which the token moves to its pool. */
export const capAtGoal = (goal) => marketCap(priceOf({ goal, reserve: 0n, sold: 0n })) * 16;

/** Known events, oldest first and without repeats, since pages can overlap by a block. */
function decode(logs, abi) {
  const found = new Map();
  for (const log of logs) {
    try {
      const { eventName: name, args } = decodeEventLog({ abi, data: log.data, topics: log.topics.filter(Boolean) });
      const at = { block: Number(log.blockNumber), index: Number(log.logIndex), time: Number(log.timeStamp), hash: log.transactionHash };
      found.set(`${at.hash}:${at.index}`, { ...at, name, args });
    } catch {} // anything that is not listed above
  }
  return [...found.values()].sort((a, b) => a.block - b.block || a.index - b.index);
}

/**
 * The launch and every curve trade of one token, oldest first, each with the price it left behind.
 * Null when the launch is missing, because the prices after it could not be worked out. `pool` is set once the token moved.
 * @param {{ data: string, topics: (string | null)[], blockNumber: string, timeStamp: string, logIndex: string, transactionHash: string }[]} logs
 * @param {string} token
 */
export function curveHistory(logs, token) {
  const [launch, ...rest] = decode(logs, events).filter((e) => e.args.token.toLowerCase() === token.toLowerCase());
  if (launch?.name !== "Created") return null;
  let state = { goal: launch.args.goal, reserve: 0n, sold: 0n };
  const points = [{ side: "launch", time: launch.time, hash: launch.hash, qms: 0n, tokens: 0n, price: priceOf(state) }];
  let pool = null;
  for (const { name, args, time, hash } of rest) {
    if (name === "Moved") {
      pool = args.pool;
      break;
    }
    const buy = name === "Bought";
    state = buy
      ? { ...state, reserve: state.reserve + args.qmsPaid - args.fee, sold: state.sold + args.tokens }
      : { ...state, reserve: state.reserve - args.qmsReceived - args.fee, sold: state.sold - args.tokens };
    points.push({ side: buy ? "buy" : "sell", time, hash, qms: buy ? args.qmsPaid : args.qmsReceived, tokens: args.tokens, price: priceOf(state) });
  }
  return { points, state, pool };
}

/**
 * QMS for one token in a pool, from its reserves.
 * @param {readonly [bigint, bigint]} reserves
 * @param {boolean} first whether the token is token0
 * @returns {number}
 */
export const poolPrice = ([reserve0, reserve1], first) => (first ? Number(reserve1) / Number(reserve0) : Number(reserve0) / Number(reserve1));

/**
 * Every swap in the token's pool, oldest first. Adding or removing liquidity keeps the price, so it is left out.
 * @param {{ data: string, topics: (string | null)[], blockNumber: string, timeStamp: string, logIndex: string, transactionHash: string }[]} logs
 * @param {string} token
 * @param {boolean} first whether the token is token0 in the pool
 */
export function poolTrades(logs, token, first) {
  const points = [];
  let reserves = null;
  for (const { name, args, time, hash } of decode(logs, poolEvents)) {
    if (name === "Sync") {
      reserves = [args.reserve0, args.reserve1]; // the pool writes its new reserves just before each swap event
      continue;
    }
    const sell = args.tokenIn.toLowerCase() === token.toLowerCase();
    points.push({ side: sell ? "sell" : "buy", time, hash, qms: sell ? args.amountOut : args.amountIn, tokens: sell ? args.amountIn : args.amountOut, price: poolPrice(reserves, first), inPool: true });
  }
  return points;
}

/** Candles of `seconds` each. One opens where the one before it closed, and a period without trades has none. */
export function candles(points, seconds) {
  const out = [];
  for (const { time, price } of points) {
    const start = Math.floor(time / seconds) * seconds;
    let last = out[out.length - 1];
    if (last?.time !== start) {
      const open = last?.close ?? price;
      last = { time: start, open, high: open, low: open, close: open };
      out.push(last);
    }
    last.high = Math.max(last.high, price);
    last.low = Math.min(last.low, price);
    last.close = price;
  }
  return out;
}

/** The price at a moment: the one left by the last trade before it. Null before the launch. */
export const priceAt = (points, time) => points.findLast((p) => p.time <= time)?.price ?? null;
