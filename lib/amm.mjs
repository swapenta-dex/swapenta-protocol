// Off-chain copy of the pool maths in SwapentaMath.sol. All amounts are bigint in the token's smallest unit.
const BPS = 10_000n;
const FEE = 30n;
const ONE = 10n ** 18n;

export function amountOut(amountIn, reserveIn, reserveOut) {
  if (amountIn <= 0n || reserveIn <= 0n || reserveOut <= 0n) return 0n;
  const input = amountIn * (BPS - FEE);
  return (input * reserveOut) / (reserveIn * BPS + input);
}

/** Null when the pool cannot supply that much. */
export function amountIn(out, reserveIn, reserveOut) {
  if (out <= 0n || reserveIn <= 0n || out >= reserveOut) return null;
  return (reserveIn * out * BPS) / ((reserveOut - out) * (BPS - FEE)) + 1n;
}

const same = (a, b) => a.toLowerCase() === b.toLowerCase();

/** Reserves ordered for selling `tokenIn`, or null when the pool does not trade that pair. */
function oriented(pool, tokenIn, tokenOut) {
  if (same(pool.token0, tokenIn) && same(pool.token1, tokenOut)) return [pool.reserve0, pool.reserve1];
  if (same(pool.token1, tokenIn) && same(pool.token0, tokenOut)) return [pool.reserve1, pool.reserve0];
  return null;
}

/** Every path of up to `maxHops` pools that visits no token twice. */
export function findRoutes(pools, from, to, maxHops = 3) {
  const live = pools.filter((p) => p.reserve0 > 0n && p.reserve1 > 0n);
  const routes = [];
  const walk = (path, hops) => {
    const here = path[path.length - 1];
    for (const pool of live) {
      const next = same(pool.token0, here) ? pool.token1 : same(pool.token1, here) ? pool.token0 : null;
      if (!next || path.some((t) => same(t, next))) continue;
      const reserves = oriented(pool, here, next);
      if (same(next, to)) routes.push({ path: [...path, next], hops: [...hops, reserves] });
      else if (hops.length + 1 < maxHops) walk([...path, next], [...hops, reserves]);
    }
  };
  walk([from], []);
  return routes;
}

function describe(route, input, output) {
  // Compare with a trade too small to move the price, fee included, so the result is price impact alone.
  let ideal = input * ONE;
  for (const [reserveIn, reserveOut] of route.hops) ideal = (ideal * (BPS - FEE) * reserveOut) / (BPS * reserveIn);
  const impactBps = ideal > 0n ? Number(((ideal - output * ONE) * BPS) / ideal) : 0;
  let left = ONE;
  for (let i = 0; i < route.hops.length; i++) left = (left * (BPS - FEE)) / BPS;
  return { path: route.path, amountIn: input, amountOut: output, impactBps: Math.max(0, impactBps), feeBps: Number(((ONE - left) * BPS) / ONE) };
}

export function quoteExactIn(pools, from, to, input) {
  let best = null;
  for (const route of findRoutes(pools, from, to)) {
    const output = route.hops.reduce((amount, [i, o]) => amountOut(amount, i, o), input);
    if (output > 0n && (!best || output > best.output)) best = { route, output };
  }
  return best && describe(best.route, input, best.output);
}

export function quoteExactOut(pools, from, to, output) {
  let best = null;
  for (const route of findRoutes(pools, from, to)) {
    const input = route.hops.reduceRight((amount, [i, o]) => (amount === null ? null : amountIn(amount, i, o)), output);
    if (input !== null && (!best || input < best.input)) best = { route, input };
  }
  return best && describe(best.route, best.input, output);
}

export const minusSlippage = (amount, bps) => (amount * (BPS - BigInt(bps))) / BPS;
export const plusSlippage = (amount, bps) => (amount * (BPS + BigInt(bps)) + BPS - 1n) / BPS;
