import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { advance, COIN, equity, fundingOwed, isLiquidatable, largestOrder, liquidationPrice, newAccount, openCost, orderProblem, perpsRules, placeOrder, USD, worstPrice } from "../lib/perps.mjs";
import { buildCandles, demoFunding, priceFeed } from "../lib/perps-feed.mjs";
import { demoFeed } from "./sim-prices.mjs";

const config = JSON.parse(readFileSync(new URL("../config/perps.json", import.meta.url)));
const rules = config.testnet;
const btc = rules.markets[0];
const sims = [["BTC", 11, 100_000, 0.028], ["ETH", 23, 2_000, 0.036], ["SOL", 37, 100, 0.048]].map(([id, seed, base, daily]) => ({ id, demo: { seed, base, daily } }));
const usd = (n) => BigInt(Math.round(n * 1e6));
/** Feed with chosen prices per block time; the last one holds. */
const feed = (prices, funding = 0) => ({ price: (_, t) => usd(prices[Math.min(t / 10, prices.length) - 1]), funding: () => funding });
const open = (more = {}) => ({ kind: "open", market: "BTC", side: "long", value: usd(1000), leverage: 10, ...more });
const start = () => newAccount(rules, 0);
/** Money is only moved, never made: what is held equals the start plus every recorded result. */
const conserved = (a) => assert.equal(
  a.balance + a.positions.reduce((s, p) => s + p.margin, 0n) + a.orders.reduce((s, o) => s + o.reserved, 0n),
  BigInt(rules.startBalance) * USD + a.history.reduce((s, h) => s + h.result, 0n));

test("an order fills at the next block's price, not the one on screen", () => {
  let a = placeOrder(start(), open(), 3, rules);
  assert.equal(a.balance, usd(10000 - 100 - 0.5));
  assert.equal(advance(a, 9, feed([50000]), rules).positions.length, 0);
  a = advance(a, 10, feed([50000]), rules);
  assert.equal(a.positions[0].entry, usd(50000));
  assert.equal(a.positions[0].size, COIN / 50n);
  conserved(a);
});
test("a fill past the price limit is cancelled and refunded in full", () => {
  const limit = worstPrice(usd(50000), "long", 50);
  assert.equal(limit, usd(50250));
  const a = advance(placeOrder(start(), open({ limit }), 3, rules), 10, feed([50251]), rules);
  assert.equal(a.balance, start().balance);
  assert.equal(a.history[0].action, "cancelled");
  assert.equal(worstPrice(usd(50000), "long", 50, false), usd(49750));
  assert.equal(worstPrice(usd(50000), "short", 50), usd(49750));
});
test("profit and loss, long and short, with both fees", () => {
  for (const [side, exit, gain] of [["long", 55000, 100], ["short", 45000, 100], ["long", 49000, -20], ["short", 51000, -20]]) {
    let a = advance(placeOrder(start(), open({ side }), 3, rules), 10, feed([50000]), rules);
    a = placeOrder(a, { kind: "close", market: "BTC", side, part: 10_000 }, 13, rules);
    a = advance(a, 20, feed([50000, exit]), rules);
    assert.equal(a.balance, start().balance + usd(gain) - usd(0.5) - usd((exit * 0.02) * 0.0005), side + exit);
    conserved(a);
  }
});
test("the liquidation price is exactly where the position becomes liquidatable", () => {
  for (const side of ["long", "short"]) for (const leverage of [2, 5, 10, 20]) for (const funding of [0n, 90_000_000n, -90_000_000n]) {
    const p = { side, size: 2_000_000n, entry: usd(50000), margin: openCost(usd(1000), leverage, rules).margin, funding };
    const at = liquidationPrice(p, btc, rules);
    const away = side === "long" ? 1n : -1n;
    assert.equal(isLiquidatable(p, at + away * usd(1), btc, rules), false, `${side} ${leverage}x safe side`);
    assert.equal(isLiquidatable(p, at - away * usd(1), btc, rules), true, `${side} ${leverage}x past it`);
  }
  assert.equal(liquidationPrice({ side: "long", size: 2_000_000n, entry: usd(50000), margin: usd(1000), funding: 0n }, btc, rules), null);
});
test("liquidation runs before a stop, and a crash cannot cost more than the margin", () => {
  const a = advance(placeOrder(start(), open({ stopLoss: usd(48000) }), 3, rules), 20, feed([50000, 30000]), rules);
  assert.equal(a.history[0].action, "liquidated");
  assert.equal(a.history[0].result, -usd(100));
  assert.equal(a.balance, start().balance - usd(100.5));
  conserved(a);
});
test("take profit and stop loss close at the block that crosses them, even much later", () => {
  const tp = advance(placeOrder(start(), open({ takeProfit: usd(51000) }), 3, rules), 5000, feed([50000, 50500, 51200, 40000]), rules);
  assert.deepEqual([tp.history[0].action, tp.history[0].price, tp.history[0].time], ["profit", usd(51200), 30]);
  const sl = advance(placeOrder(start(), open({ side: "short", stopLoss: usd(51000) }), 3, rules), 30, feed([50000, 51100]), rules);
  assert.equal(sl.history[0].action, "stop");
  conserved(tp); conserved(sl);
});
test("funding: longs pay shorts at a positive rate, one hour adds up exactly", () => {
  for (const [side, sign] of [["long", 1n], ["short", -1n]]) {
    const a = advance(placeOrder(start(), open({ side }), 3, rules), 10 + 3600, feed([50000], 50_000), rules);
    assert.equal(fundingOwed(a.positions[0], rules), sign * usd(0.05)); // 1,000 USDT at 0.005%
  }
});
test("adding to a position averages the entry; a partial close keeps the rest", () => {
  let a = advance(placeOrder(start(), open(), 3, rules), 10, feed([50000], 50_000), rules);
  a = advance(placeOrder(a, open(), 13, rules), 20, feed([50000, 40000 + 6000], 50_000), rules);
  const p = a.positions[0];
  const exact = 2000 / (0.02 + 1000 / 46000);
  assert.ok(Math.abs(Number(p.entry) / 1e6 - exact) < 0.01);
  conserved(a);
  a = advance(placeOrder(a, { kind: "close", market: "BTC", side: "long", part: 2_500 }, 23, rules), 30, feed([1, 1, 47000]), rules);
  assert.equal(a.positions[0].size, p.size - p.size / 4n);
  conserved(a);
});
test("orders that make no sense are refused with a reason", () => {
  const check = (o) => orderProblem(open(o), start(), usd(50000), btc, rules);
  assert.equal(check({}), null);
  assert.match(check({ value: null }), /Enter/);
  assert.match(check({ value: usd(5) }), /smallest/);
  assert.match(check({ leverage: 21 }), /Leverage/);
  assert.match(check({ value: usd(200000), leverage: 20 }), /balance/);
  assert.match(check({ takeProfit: usd(49000) }), /above/);
  assert.match(check({ stopLoss: usd(51000) }), /below/);
  assert.match(check({ stopLoss: usd(45000) }), /liquidation/);
  assert.match(check({ side: "short", takeProfit: usd(51000) }), /below/);
  for (const leverage of [1, 3, 20]) assert.equal(check({ value: largestOrder(start().balance, leverage, rules), leverage }), null);
});
test("random trading never makes or loses money outside the records, and step size does not matter", () => {
  const live = demoFeed(sims);
  let seed = 7;
  const rnd = (n) => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) % n;
  let a = newAccount(rules, 1_800_000_000);
  let b = a;
  for (let t = 1_800_000_000, i = 0; i < 150; i++) {
    const m = rules.markets[rnd(3)];
    const side = rnd(2) ? "long" : "short";
    const mark = live.price(m.id, t);
    const order = rnd(3) ? open({ market: m.id, side, value: usd(10 + rnd(900)), leverage: 1 + rnd(m.maxLeverage), limit: worstPrice(mark, side, 30) }) : { kind: "close", market: m.id, side, part: 1 + rnd(10_000) };
    if (order.kind === "close" || !orderProblem(order, a, mark, m, rules)) { a = placeOrder(a, order, t, rules); b = placeOrder(b, order, t, rules); }
    const end = t + 1 + rnd(20_000);
    a = advance(a, end, live, rules);
    for (let s = t; s < end; s += 977) b = advance(b, s, live, rules);
    b = advance(b, end, live, rules);
    t = end;
    if (a.history.length < 200) conserved(a);
    assert.ok(a.balance >= 0n);
    for (const p of a.positions) assert.ok(p.size > 0n && equity(p, live.price(p.market, a.time), rules) > 0n);
    assert.deepEqual(b, a);
  }
  assert.ok(new Set(a.history.map((h) => h.action)).size >= 3);
});
test("a published price stands until the next one", () => {
  const f = priceFeed();
  assert.throws(() => f.price("BTC", 1), /No price/);
  f.add("BTC", [[100, 50_000], [160, 50_100.5]]);
  f.add("BTC", [[40, 49_000], [160, 50_100.5]]);
  assert.deepEqual([10, 40, 99, 100, 159, 160, 999].map((t) => Number(f.price("BTC", t)) / 1e6), [49_000, 49_000, 49_000, 50_000, 50_000, 50_100.5, 50_100.5]);
  assert.equal(f.points("BTC").length, 3);
});
test("a liquidation while away happens at the first price that crossed, not the latest one", () => {
  const f = priceFeed();
  f.add("BTC", [[0, 50_000], [7_200, 44_000], [90_000, 60_000]]);
  const a = advance(placeOrder(start(), open(), 3, rules), 90_010, f, rules);
  assert.deepEqual([a.history[0].action, a.history[0].price, a.history[0].time], ["liquidated", usd(44_000), 7_200]);
});
test("candles: close times become starts, half hours join into hours, live prices extend the last one", () => {
  const H = 3_600, base = 1_798_455_600; // a published close time that falls on a full hour
  const row = (n, o, h, l, c) => [(base + n * 1_800) * 1_000, o, h, l, c];
  const rows = [row(0, 1, 9, 1, 1), row(1, 10, 12, 9, 11), row(2, 11, 15, 10, 14), row(3, 14, 14, 13, 13)];
  assert.deepEqual(buildCandles(rows, 1_800, H, []), [
    { time: base, open: 10, high: 15, low: 9, close: 14 }, { time: base + H, open: 14, high: 14, low: 13, close: 13 }]);
  const live = [[base + 100, 99], [base + 5_500, 16], [base + 2 * H + 5, 12]];
  assert.deepEqual(buildCandles(rows, 1_800, H, live).slice(1), [
    { time: base + H, open: 14, high: 16, low: 13, close: 16 }, { time: base + 2 * H, open: 16, high: 16, low: 12, close: 12 }]);
});
test("demo funding stays in its range and goes both ways", () => {
  const rates = Array.from({ length: 2_000 }, (_, i) => demoFunding("ETH", i * 3_600));
  assert.ok(Math.min(...rates) >= -40_000 && Math.max(...rates) <= 60_000);
  assert.ok(rates.some((r) => r < -20_000) && rates.some((r) => r > 40_000));
});
test("demo perps cannot reach mainnet, and real perps cannot be switched on", () => {
  assert.equal(perpsRules(config, "testnet", "testnet").mode, "demo");
  assert.equal(perpsRules(config, "mainnet", "mainnet"), null);
  assert.throws(() => perpsRules({ mainnet: rules }, "mainnet", "mainnet"), /mainnet/);
  assert.throws(() => perpsRules({ testnet: { ...rules, mode: "onchain" } }, "testnet", "testnet"), /do not exist/);
});
