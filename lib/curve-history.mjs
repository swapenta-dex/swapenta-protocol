// The price of a token on its curve over time, rebuilt from the curve's own events. No network access here.
import { decodeEventLog, parseAbi } from "viem";
import { priceOf, SUPPLY } from "./curve.mjs";

const events = parseAbi([
  "event Created(address indexed token, address indexed creator, address pool, string name, string symbol, uint256 goal)",
  "event Bought(address indexed token, address indexed buyer, uint256 qmsPaid, uint256 fee, uint256 tokens)",
  "event Sold(address indexed token, address indexed seller, uint256 tokens, uint256 qmsReceived, uint256 fee)",
]);
const WHOLE = Number(SUPPLY / 10n ** 18n);

/** What all tokens together would cost at one token's price. Only a size to compare with: nobody could sell them all at it. */
export const marketCap = (price) => price * WHOLE;
/** The market cap at which the token moves to its pool. */
export const capAtGoal = (goal) => marketCap(priceOf({ goal, reserve: 0n, sold: 0n })) * 16;

/**
 * The launch and every trade of one token, oldest first, each with the price it left behind.
 * Null when the launch is missing, because the prices after it could not be worked out.
 * @param {{ data: string, topics: (string | null)[], blockNumber: string, timeStamp: string, logIndex: string, transactionHash: string }[]} logs
 * @param {string} token
 */
export function curveHistory(logs, token) {
  const found = new Map();
  for (const log of logs) {
    let event;
    try {
      event = decodeEventLog({ abi: events, data: log.data, topics: log.topics.filter(Boolean) });
    } catch {
      continue; // the move, and anything that is not ours
    }
    if (event.args.token.toLowerCase() !== token.toLowerCase()) continue;
    const at = { block: Number(log.blockNumber), index: Number(log.logIndex), time: Number(log.timeStamp), hash: log.transactionHash };
    found.set(`${at.hash}:${at.index}`, { ...at, name: event.eventName, args: event.args }); // pages can overlap by a block
  }
  const [launch, ...rest] = [...found.values()].sort((a, b) => a.block - b.block || a.index - b.index);
  if (launch?.name !== "Created") return null;
  let state = { goal: launch.args.goal, reserve: 0n, sold: 0n };
  const points = [{ side: "launch", time: launch.time, hash: launch.hash, qms: 0n, tokens: 0n, price: priceOf(state) }];
  for (const { name, args, time, hash } of rest) {
    const buy = name === "Bought";
    state = buy
      ? { ...state, reserve: state.reserve + args.qmsPaid - args.fee, sold: state.sold + args.tokens }
      : { ...state, reserve: state.reserve - args.qmsReceived - args.fee, sold: state.sold - args.tokens };
    points.push({ side: buy ? "buy" : "sell", time, hash, qms: buy ? args.qmsPaid : args.qmsReceived, tokens: args.tokens, price: priceOf(state) });
  }
  return { points, state };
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
