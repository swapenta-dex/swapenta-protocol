import { test } from "node:test";
import assert from "node:assert/strict";
import { FOR_SALE, leastTokens, priceOf, progressBps, quoteBuy, quoteSell, SUPPLY } from "../lib/curve.mjs";

const Q = 10n ** 18n;
const start = (goal) => ({ goal, reserve: 0n, sold: 0n });
const bought = (c, q) => ({ ...c, reserve: c.reserve + q.cost - q.fee, sold: c.sold + q.tokens });

test("starts low, ends 16 times higher, and leaves 200 million for a pool at the same price", () => {
  const c = start(20n * Q);
  const all = quoteBuy(c, 100n * Q);
  assert.equal(all.moves, true);
  assert.equal(all.cost + all.back, 100n * Q);
  assert.ok(all.tokens <= FOR_SALE && FOR_SALE - all.tokens < 10n ** 10n);
  const end = bought(c, all);
  assert.ok(Math.abs(priceOf(end) / priceOf(c) - 16) < 1e-6);
  assert.ok(Math.abs(Number(end.reserve) / Number(SUPPLY - end.sold) / priceOf(end) - 1) < 1e-6);
  assert.equal(progressBps(end), 10_000);
});
test("a round trip costs two fees and never pays", () => {
  let c = bought(start(20n * Q), quoteBuy(start(20n * Q), 3n * Q));
  const b = quoteBuy(c, Q);
  const s = quoteSell(bought(c, b), b.tokens);
  assert.ok(s.qms < Q && s.qms > (Q * 993n) / 1000n);
});
test("refuses what cannot be traded", () => {
  const c = start(20n * Q);
  assert.equal(quoteBuy(c, 0n), null);
  assert.equal(quoteBuy(c, 1n), null);
  assert.equal(quoteSell(c, Q), null);
});
test("the limit covers the whole amount sent, so a purchase cut short keeps its price", () => {
  const b = quoteBuy(start(20n * Q), 40n * Q);
  const least = leastTokens(b, 50);
  assert.ok(b.tokens * 40n * Q >= least * b.cost);
  assert.ok((b.tokens * 40n * Q * 990n) / 1000n < least * b.cost);
});
