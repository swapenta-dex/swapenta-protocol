import { test } from "node:test";
import assert from "node:assert/strict";
import { amountIn, amountOut, findRoutes, minusSlippage, plusSlippage, quoteExactIn, quoteExactOut } from "../lib/amm.mjs";

const pool = (token0, token1, reserve0, reserve1) => ({ token0, token1, reserve0, reserve1 });
const e18 = 10n ** 18n;

test("matches the contract's worked example", () => {
  const million = 1_000_000n * e18;
  assert.equal(amountOut(1_000n * e18, million, million), (997n * e18 * million) / (million + 997n * e18));
});
test("exact output quote is always enough", () => {
  for (let i = 1n; i < 2_000n; i += 7n) {
    const needed = amountIn(i, 5_000n, 3_000n);
    assert.ok(amountOut(needed, 5_000n, 3_000n) >= i);
  }
  assert.equal(amountIn(3_000n, 5_000n, 3_000n), null);
});
test("routes through other pools and picks the better price", () => {
  const pools = [pool("a", "b", 1_000n * e18, 1_000n * e18), pool("b", "c", 1_000n * e18, 1_000n * e18), pool("a", "c", 1n * e18, 1n * e18)];
  assert.equal(findRoutes(pools, "a", "c").length, 2);
  assert.deepEqual(quoteExactIn(pools, "a", "c", 10n * e18).path, ["a", "b", "c"]);
  assert.deepEqual(quoteExactIn(pools, "a", "c", e18 / 1_000n).path, ["a", "c"]);
  assert.deepEqual(quoteExactOut(pools, "a", "c", 10n * e18).path, ["a", "b", "c"]);
  assert.equal(quoteExactIn(pools, "a", "x", 1n), null);
});
test("impact excludes the fee", () => {
  const pools = [pool("a", "b", 1_000n * e18, 1_000n * e18)];
  assert.equal(quoteExactIn(pools, "a", "b", e18 / 1_000n).impactBps, 0);
  const big = quoteExactIn(pools, "a", "b", 100n * e18);
  assert.ok(big.impactBps > 900 && big.impactBps < 920);
  assert.equal(big.feeBps, 30);
});
test("slippage rounds against the user's limit, never past it", () => {
  assert.equal(minusSlippage(1_000n, 50), 995n);
  assert.equal(plusSlippage(1_001n, 50), 1_007n);
});
