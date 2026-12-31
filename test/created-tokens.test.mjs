import { test } from "node:test";
import assert from "node:assert/strict";
import { listedPools, mayOpenPool, misleading, nameProblem, poolsFor, readSaved, supplyProblem, symbolProblem, withCreatedPrices } from "../lib/created-tokens.mjs";
import { pricesIn } from "../lib/activity.mjs";
import { quoteExactIn } from "../lib/amm.mjs";

const listed = ["QMS", "tUSD", "tUSDT", "tUSDC", "tETH", "tBTC"];
const at = (n) => `0x${String(n).padStart(40, "0")}`;
const [USD, QMS, MOON, SUN] = [at(1), at(2), at(3), at(4)];
const created = (a) => [MOON, SUN].includes(a);
const pool = (n, token0, token1, reserve0, reserve1) => ({ address: at(100 + n), token0, token1, reserve0, reserve1, supply: 1n, shares: 0n });
const decimals = { [USD]: 6, [QMS]: 18, [MOON]: 18, [SUN]: 18 };
const base = pool(1, USD, QMS, 1_000n * 10n ** 6n, 10n * 10n ** 18n); // 1 QMS = 100 tUSD

test("fields accept what the contract accepts", () => {
  for (const name of ["a", "Moon Coin", "x".repeat(32)]) assert.equal(nameProblem(name), null);
  for (const name of ["", " Moon", "Moon ", "Moon  Coin", "x".repeat(33), "Moon-1", "Мoon", "Moon\u202e", "قمر"]) assert.ok(nameProblem(name), name);
  for (const symbol of ["AB", "moon", "A123456789"]) assert.equal(symbolProblem(symbol), null);
  for (const symbol of ["", "A", "ABCDEFGHIJK", "A B", "$AB", "ΑΒ"]) assert.ok(symbolProblem(symbol), symbol);
  for (const supply of ["1", "1000000", "1000000000000000"]) assert.equal(supplyProblem(supply), null);
  for (const supply of ["", "0", "000", "1.5", "-1", "1000000000000001", "1e5", "9".repeat(41)]) assert.ok(supplyProblem(supply), supply);
});

test("known coins, our own tokens and look-alikes are refused", () => {
  for (const symbol of ["BTC", "btc", "USDT", "US0T", "USD7", "tUSD", "TUSDT", "WETH", "stETH", "QMS", "0P", "B7C", "D0GE", "SWAPENTA", "BNB", "8N8"])
    assert.ok(misleading("Plain", symbol, listed), symbol);
  for (const name of ["Bitcoin", "Wrapped Bitcoin", "B1TC0IN", "Tether USD", "E T H E R E U M", "Official Moon", "Verified Token", "Swapenta Coin", "USDT"]) assert.ok(misleading(name, "PLAIN", listed), name);
  for (const [name, symbol] of [["Moon Coin", "MOON"], ["Baghdad Test", "BGD"], ["Star", "STAR"], ["Stop Sign", "STOP"], ["Winner", "WIN"], ["Test Cat", "TCAT"]]) assert.equal(misleading(name, symbol, listed), null, symbol);
});

test("a route never passes through a created token", () => {
  // Going through MOON would pay far more, which is exactly the bait to refuse.
  const pools = [base, pool(2, USD, MOON, 1n * 10n ** 9n, 10n ** 21n), pool(3, QMS, MOON, 10n ** 21n, 10n ** 21n)];
  const straight = quoteExactIn(poolsFor(pools, created, USD, QMS), USD, QMS, 10n ** 6n);
  assert.deepEqual(straight.path, [USD, QMS]);
  assert.ok(quoteExactIn(pools, USD, QMS, 10n ** 6n).path.includes(MOON), "the bait works without the rule");
  assert.equal(poolsFor(pools, created, USD, MOON).length, 3);
});

test("a created token cannot move the price of a listed one", () => {
  const baited = [pool(2, USD, MOON, 10n ** 9n, 10n ** 15n), pool(3, QMS, MOON, 10n ** 18n, 10n ** 32n)];
  // A listed token without its own tUSD pool would take its price from MOON.
  assert.ok(pricesIn(USD, baited, decimals)[QMS] > 1e15);
  assert.equal(pricesIn(USD, listedPools(baited, created), decimals)[QMS], undefined);
  const pools = [base, ...baited];
  const prices = withCreatedPrices(pricesIn(USD, listedPools(pools, created), decimals), pools, created, decimals);
  assert.equal(prices[QMS], 100);
  assert.equal(prices[MOON], 1_000_000);
  assert.equal(prices[SUN], undefined);
});

test("new pools need tUSD or QMS on one side", () => {
  assert.equal(mayOpenPool(MOON, USD, [USD, QMS]), true);
  assert.equal(mayOpenPool(QMS, MOON, [USD, QMS]), true);
  for (const [a, b] of [[MOON, SUN], [MOON, at(9)], [USD, USD]]) assert.equal(mayOpenPool(a, b, [USD, QMS]), false);
});

test("tokens saved on the device are checked again when read", () => {
  const good = { address: MOON, name: "Moon Coin", symbol: "MOON" };
  assert.deepEqual(readSaved(JSON.stringify([good]), listed), [{ ...good, decimals: 18, created: true }]);
  for (const bad of ["", "{", "null", "{}", "[1]", JSON.stringify([{ ...good, symbol: "USDT" }]), JSON.stringify([{ ...good, address: "0x1" }]), JSON.stringify([{ ...good, name: "<b>" }])]) assert.deepEqual(readSaved(bad, listed), [], bad);
  assert.equal(readSaved(JSON.stringify([good, good]), listed).length, 1);
  assert.equal(readSaved(JSON.stringify([{ ...good, decimals: 2 }]), listed)[0].decimals, 18);
});
