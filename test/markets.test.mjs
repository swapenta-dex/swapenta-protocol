import { test } from "node:test";
import assert from "node:assert/strict";
import { fits, marketOf, mayOpen, refusal, tradeMarket, tradePools } from "../lib/markets.mjs";
import { quoteExactIn } from "../lib/amm.mjs";
import { pricesIn } from "../lib/activity.mjs";
import { readJson } from "../scripts/project.mjs";

const { tokens, units } = await readJson("config/tokens/testnet.json");
const outside = await readJson("config/outside-tokens.json");
const QMS = { symbol: "QMS", address: "0x9450eDe6d8b44133db530873928168421996fBCF", native: true };
const by = Object.fromEntries([QMS, ...tokens].map((t) => [t.symbol, t]));
const MOON = { symbol: "MOON", address: "0x" + "1".repeat(40), created: true };
const fresh = ["USDT", "USDC", "WETH", "WBTC"], old = ["tUSDT", "tUSDC", "tETH", "tBTC"];
const tokenAt = (a) => [QMS, MOON, ...tokens].find((t) => t.address.toLowerCase() === a.toLowerCase());

test("the list has four new tokens, tUSD and four old ones, each once", () => {
  assert.deepEqual(tokens.map((t) => t.symbol), [...fresh, "tUSD", ...old]);
  assert.equal(new Set(tokens.map((t) => t.address.toLowerCase())).size, 9);
  assert.deepEqual(units, { new: "USDC", old: "tUSD" });
  for (const s of fresh) assert.ok(by[s].market === "new" && !by[s].retired && by[s].issuer === outside.issuer, s);
  for (const s of old) assert.ok(by[s].market === "old" && by[s].retired && !by[s].issuer, s);
});
test("the old addresses have not changed", () => assert.deepEqual(["tUSD", ...old].map((s) => by[s].address), [
  "0xf27B542087336Bc8c5E25E1b1CC39b77347e0397", "0x27ceFDFD653B5305159e8c9aF8C6462796372863", "0xa41fa867f8d93eA298b1b6cC3241B0880666E0f1",
  "0xeAc91730f8fc637B73491CD814CD86b9336e7018", "0xeB953A37C4e5AB93E1E5c4ee30fdAB513826EC12"]));

test("new tokens pair with QMS and nothing else", () => {
  for (const s of fresh) for (const other of [QMS, MOON, ...tokens]) {
    if (other.symbol === s) continue;
    assert.equal(fits(by[s], other), other === QMS, `${s} ${other.symbol}`);
    assert.equal(mayOpen(other, by[s]), other === QMS, `${other.symbol} ${s}`);
  }
  assert.equal(refusal(by.USDC, by.tUSD), "USDC pairs only with QMS");
});
test("old tokens keep their tUSD pools and get no new ones", () => {
  for (const s of old) {
    assert.equal(fits(by[s], by.tUSD), true);
    assert.equal(mayOpen(by[s], by.tUSD), false);
    assert.equal(fits(by[s], QMS), false);
  }
  assert.equal(mayOpen(QMS, by.tUSD), true);
  assert.equal(mayOpen(MOON, QMS) && mayOpen(MOON, by.tUSD), true);
});
test("every pool belongs to one market", () => {
  assert.equal(marketOf(QMS, by.WETH), "new");
  assert.equal(marketOf(QMS, by.tUSD), "old");
  assert.equal(marketOf(by.tETH, by.tUSD), "old");
  assert.equal(marketOf(by.USDC, by.tUSD), null);
});

const pool = (a, b, reserve0, reserve1) => ({ address: `0x${a.symbol}${b.symbol}`, token0: a.address, token1: b.address, reserve0, reserve1, supply: 1n });
const pools = [
  pool(QMS, by.tUSD, 5n * 10n ** 18n, 1_800n * 10n ** 6n), pool(by.tUSDC, by.tUSD, 10n ** 12n, 10n ** 12n),
  pool(QMS, by.USDC, 10n ** 19n, 5n * 10n ** 6n), pool(QMS, by.WETH, 10n ** 19n, 3n * 10n ** 15n),
  pool(by.USDC, by.tUSD, 10n ** 12n, 1n), // opened by someone outside the app, as bait
];
const quote = (a, b) => quoteExactIn(tradePools(pools, tokenAt, a, b), a.address, b.address, a.native || a.decimals === 18 ? 10n ** 15n : 10n ** 6n)?.path.map((x) => tokenAt(x).symbol) ?? null;
test("free tUSD and old tokens have no route into the new pools, or back", () => {
  for (const [a, b] of [["tUSD", "USDC"], ["tUSDC", "USDC"], ["USDC", "tUSD"], ["WETH", "tETH"]]) {
    assert.equal(tradeMarket(by[a], by[b]), "both");
    assert.equal(quote(by[a], by[b]), null, `${a} ${b}`);
  }
});
test("trades inside one market work and stay there", () => {
  assert.deepEqual(quote(by.USDC, by.WETH), ["USDC", "QMS", "WETH"]);
  assert.deepEqual(quote(QMS, by.USDC), ["QMS", "USDC"]);
  assert.deepEqual(quote(QMS, by.tUSD), ["QMS", "tUSD"]);
  assert.deepEqual(quote(QMS, by.tUSDC), ["QMS", "tUSD", "tUSDC"]);
});
test("QMS has a separate price in each market", () => {
  const decimals = Object.fromEntries([QMS, ...tokens].map((t) => [t.address.toLowerCase(), t.decimals ?? 18]));
  const price = (market, unit) => pricesIn(by[unit].address, pools.filter((p) => marketOf(tokenAt(p.token0), tokenAt(p.token1)) === market), decimals);
  assert.equal(price("old", "tUSD")[QMS.address.toLowerCase()], 360);
  assert.equal(price("new", "USDC")[QMS.address.toLowerCase()], 0.5);
  assert.equal(price("new", "USDC")[by.tUSD.address.toLowerCase()], undefined);
});
test("the crumbs left in an emptied pool set no price", () => {
  const decimals = { [QMS.address.toLowerCase()]: 18, [by.USDC.address.toLowerCase()]: 6 };
  const crumbs = [pool(QMS, by.USDC, 1_000n, 1n)];
  assert.ok(pricesIn(by.USDC.address, crumbs, decimals)[QMS.address.toLowerCase()] > 100);
  assert.equal(pricesIn(by.USDC.address, crumbs, decimals, 1)[QMS.address.toLowerCase()], undefined);
  assert.equal(pricesIn(by.USDC.address, [pool(QMS, by.USDC, 2n * 10n ** 18n, 10n ** 6n)], decimals, 1)[QMS.address.toLowerCase()], 0.5);
});
