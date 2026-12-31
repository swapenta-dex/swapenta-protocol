// Two markets that never mix. "new" holds QMS and the outside test tokens, counted in USDC. "old" holds tUSD and the
// first Swapenta test tokens, counted in tUSD. QMS trades in both, at two unrelated prices. No network access here.
//
// A token is { address, native?, created?, market?, retired? }. QMS and created tokens belong to no market.

const same = (a, b) => a.address.toLowerCase() === b.address.toLowerCase();
const isBase = (t) => t.market === "old" && !t.retired; // tUSD

/** Whether the app offers a pool for these two: existing ones to use, and possibly new ones to open. */
export function fits(a, b) {
  if (same(a, b)) return false;
  for (const [x, y] of [[a, b], [b, a]]) {
    if (x.market === "new") return Boolean(y.native);
    if (x.retired) return isBase(y);
  }
  return Boolean(a.native || b.native || isBase(a) || isBase(b));
}

/** Old tokens keep their pools, and get no new ones. */
export const mayOpen = (a, b) => fits(a, b) && !a.retired && !b.retired;

/** What to say when a pool may not be opened. */
export function refusal(a, b) {
  const outside = [a, b].find((t) => t.market === "new");
  if (outside) return `${outside.symbol} pairs only with QMS`;
  if (a.retired || b.retired) return "Old tokens get no new pools";
  return "New pools need tUSD or QMS";
}

/** The market a pool belongs to. Null for a pool that joins the two, which the app never uses. */
export function marketOf(x, y) {
  if (!fits(x, y)) return null;
  return x.market === "new" || y.market === "new" ? "new" : x.market === "old" || y.market === "old" ? "old" : "new";
}

/** The market of a trade, or "both" when it would have to cross from one to the other. */
export function tradeMarket(from, to) {
  const sides = new Set([from.market, to.market].filter(Boolean));
  return sides.size === 2 ? "both" : (sides.values().next().value ?? null);
}

/** Pools a trade may use. Free tUSD can therefore never reach the new pools in one trade. */
export function tradePools(pools, tokenAt, from, to) {
  const market = tradeMarket(from, to);
  if (market === "both") return [];
  return pools.filter((p) => {
    const own = marketOf(tokenAt(p.token0), tokenAt(p.token1));
    return own && (!market || own === market || tokenAt(p.token0).created || tokenAt(p.token1).created);
  });
}
