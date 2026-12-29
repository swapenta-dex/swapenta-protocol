// The rules of a perpetual position: margin, funding, liquidation, triggers and settlement.
// Integers only and no clock, storage or network, so a contract can follow the same steps and be checked against this file.
//
// USDT amounts and prices have 6 decimals. Position sizes, in whole coins, have 8.
export const USD = 1_000_000n;
export const COIN = 100_000_000n;
const BPS = 10_000n;
const HISTORY = 200;

const max = (a, b) => (a > b ? a : b);
/** Division rounded up, for amounts the trader owes. */
const up = (a, b) => (a + b - 1n) / b;

export const notional = (size, price) => (size * price) / COIN;
export const profit = (p, price) => (notional(p.size, price) - notional(p.size, p.entry)) * (p.side === "long" ? 1n : -1n);

/**
 * Funding owed so far; negative when the trader is owed. `p.funding` adds up one hourly rate per block, in billionths,
 * so nothing is lost to rounding until it is settled here.
 */
export function fundingOwed(p, rules) {
  const paid = (notional(p.size, p.entry) * p.funding) / (1_000_000_000n * BigInt(3_600 / rules.blockSeconds));
  return p.side === "long" ? paid : -paid;
}
/** @type {(p: any, price: bigint, rules: any) => bigint} */
export const equity = (p, price, rules) => p.margin + profit(p, price) - fundingOwed(p, rules);

/** The mark price at which equity falls to the maintenance margin. Null when no price can do that. */
export function liquidationPrice(p, market, rules) {
  const kept = p.margin - fundingOwed(p, rules);
  const cost = notional(p.size, p.entry);
  const maintenance = BigInt(market.maintenanceBps);
  const [value, part] = p.side === "long" ? [cost - kept, BPS - maintenance] : [cost + kept, BPS + maintenance];
  return value > 0n ? (value * BPS * COIN) / (part * p.size) : null;
}
export const isLiquidatable = (p, price, market, rules) => equity(p, price, rules) < (notional(p.size, price) * BigInt(market.maintenanceBps)) / BPS;

/** What opening costs: `value` is the position size in USDT. */
export function openCost(value, leverage, rules) {
  const margin = up(value, BigInt(leverage));
  const fee = up(value * BigInt(rules.feeBps), BPS);
  return { margin, fee, total: margin + fee };
}
/** Largest position the balance can open. */
export const largestOrder = (balance, leverage, rules) => max(0n, (balance * BPS * BigInt(leverage)) / (BPS + BigInt(rules.feeBps * leverage)) - 2n);
export const worstPrice = (price, side, slippageBps, opening = true) => (price * (BPS + BigInt(slippageBps) * ((side === "long") === opening ? 1n : -1n))) / BPS;

/** A sentence when the order cannot be placed, otherwise null. `price` is the current mark price. */
export function orderProblem(order, account, price, market, rules) {
  const { value, leverage, side, takeProfit, stopLoss } = order;
  if (!value) return "Enter a size";
  if (!Number.isInteger(leverage) || leverage < 1 || leverage > market.maxLeverage) return `Leverage goes from 1x to ${market.maxLeverage}x`;
  if (value < BigInt(rules.minOrder) * USD) return `The smallest order is ${rules.minOrder} ${rules.quote}`;
  if (openCost(value, leverage, rules).total > account.balance) return "Not enough balance";
  const draft = { side, size: (value * COIN) / price, entry: price, margin: openCost(value, leverage, rules).margin, funding: 0n };
  return triggerProblem({ takeProfit, stopLoss }, draft, price, market, rules);
}
export function triggerProblem({ takeProfit, stopLoss }, p, price, market, rules) {
  const long = p.side === "long";
  if (takeProfit && (long ? takeProfit <= price : takeProfit >= price)) return `Take profit must be ${long ? "above" : "below"} the mark price`;
  if (stopLoss && (long ? stopLoss >= price : stopLoss <= price)) return `Stop loss must be ${long ? "below" : "above"} the mark price`;
  const liquidation = liquidationPrice(p, market, rules);
  if (stopLoss && liquidation && (long ? stopLoss <= liquidation : stopLoss >= liquidation)) return "Stop loss is past the liquidation price";
  return null;
}

export const newAccount = (rules, time) => ({ version: 1, time, nextId: 1, balance: BigInt(rules.startBalance) * USD, positions: [], orders: [], history: [] });
export const positionId = (market, side) => `${market}-${side}`;

/** Orders wait for the next block and fill at its price, so nobody can trade on a price they have already seen. */
export function placeOrder(account, order, time, rules) {
  const at = (Math.floor(time / rules.blockSeconds) + 1) * rules.blockSeconds;
  const reserved = order.kind === "open" ? openCost(order.value, order.leverage, rules).total : 0n;
  return { ...account, nextId: account.nextId + 1, balance: account.balance - reserved, orders: [...account.orders, { ...order, id: account.nextId, at, reserved }] };
}
/** @type {(account: any, id: string, triggers: { takeProfit?: bigint | null, stopLoss?: bigint | null }) => any} */
export const setTriggers = (account, id, { takeProfit = null, stopLoss = null }) => ({
  ...account, positions: account.positions.map((p) => (p.id === id ? { ...p, takeProfit, stopLoss } : p)),
});

/**
 * Settles every block after `account.time` up to `now`. `feed.price(market, time)` and `feed.funding(market, time)` supply
 * the oracle price and the hourly rate in billionths. The result depends only on the inputs.
 */
export function advance(account, now, feed, rules) {
  const step = rules.blockSeconds;
  const last = Math.floor(now / step) * step;
  if (last <= account.time) return account;
  const next = { ...account, time: last, positions: account.positions.map((p) => ({ ...p })), orders: [...account.orders], history: [...account.history] };
  const market = (id) => rules.markets.find((m) => m.id === id);

  for (let time = (Math.floor(account.time / step) + 1) * step; time <= last && (next.positions.length || next.orders.length); time += step) {
    for (const p of [...next.positions]) {
      const price = feed.price(p.market, time);
      const long = p.side === "long";
      p.funding += BigInt(feed.funding(p.market, time));
      if (isLiquidatable(p, price, market(p.market), rules)) settle(next, p, BPS, price, "liquidated", time, rules);
      else if (p.stopLoss && (long ? price <= p.stopLoss : price >= p.stopLoss)) settle(next, p, BPS, price, "stop", time, rules);
      else if (p.takeProfit && (long ? price >= p.takeProfit : price <= p.takeProfit)) settle(next, p, BPS, price, "profit", time, rules);
    }
    for (const order of next.orders.filter((o) => o.at <= time)) {
      next.orders = next.orders.filter((o) => o !== order);
      fill(next, order, feed.price(order.market, time), time, rules);
    }
  }
  next.history = next.history.slice(0, HISTORY);
  return next;
}

function record(account, entry) {
  account.history.unshift({ id: account.nextId++, ...entry });
}

function fill(account, order, price, time, rules) {
  const { market, side } = order;
  const held = account.positions.find((p) => p.id === positionId(market, side));
  const buying = (order.kind === "open") === (side === "long");
  const missed = order.limit && (buying ? price > order.limit : price < order.limit);
  if (missed || (order.kind === "close" && !held)) {
    account.balance += order.reserved;
    return record(account, { time, market, side, action: "cancelled", size: 0n, price, result: 0n });
  }
  if (order.kind === "close") return settle(account, held, BigInt(order.part), price, "closed", time, rules);

  const { margin, fee } = openCost(order.value, order.leverage, rules);
  const size = (order.value * COIN) / price;
  const triggers = { takeProfit: order.takeProfit ?? held?.takeProfit ?? null, stopLoss: order.stopLoss ?? held?.stopLoss ?? null };
  let settled = 0n;
  if (held) {
    settled = fundingOwed(held, rules);
    const total = held.size + size;
    // Rounded against the trader, so repeated small orders cannot create value.
    const cost = held.entry * held.size + price * size;
    Object.assign(held, { entry: side === "long" ? up(cost, total) : cost / total, size: total, margin: held.margin - settled + margin, funding: 0n, ...triggers });
  } else {
    account.positions.push({ id: positionId(market, side), market, side, size, entry: price, margin, funding: 0n, openedAt: time, ...triggers });
  }
  record(account, { time, market, side, action: "opened", size, price, result: -fee - settled });
}

/** Closes `part` (of 10,000) at `price`. A position can never cost more than its own margin. */
function settle(account, p, part, price, action, time, rules) {
  const size = (p.size * part) / BPS;
  const slice = { ...p, size, margin: (p.margin * part) / BPS };
  const value = notional(size, price);
  const fee = up(value * BigInt(rules.feeBps + (action === "liquidated" ? rules.liquidationFeeBps : 0)), BPS);
  const paidOut = max(0n, equity(slice, price, rules) - fee);
  account.balance += paidOut;
  record(account, { time, market: p.market, side: p.side, action, size, price, result: paidOut - slice.margin });
  if (part === BPS) account.positions = account.positions.filter((x) => x !== p);
  else Object.assign(p, { size: p.size - size, margin: p.margin - slice.margin });
}

/** Refuses any setup that would show demo trading as real, or real trading before contracts exist. */
export function perpsRules(all, network, environment) {
  const rules = all[network];
  if (!rules || rules.mode === "off") return null;
  if (rules.mode !== "demo") throw new Error(`Perps mode "${rules.mode}" needs audited contracts, which do not exist yet`);
  if (environment === "mainnet") throw new Error("Demo perps must not run on a mainnet build");
  return rules;
}
