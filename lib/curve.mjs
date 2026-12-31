// The bonding curve's arithmetic, the same as in SwapentaCurve.sol. All amounts are bigint. No network access here.
const BPS = 10_000n;
const FEE = 30n;
const ONE = 10n ** 18n;
export const SUPPLY = 1_000_000_000n * ONE;
export const FOR_SALE = 800_000_000n * ONE;
export const VIRTUAL_TOKENS = (FOR_SALE * 4n) / 3n;
const up = (a, b) => (a + b - 1n) / b;

const sides = ({ goal, reserve, sold }) => [up(goal, 3n) + reserve, VIRTUAL_TOKENS - sold];
/** QMS for one whole token, as a number. */
export const priceOf = (curve) => { const [x, y] = sides(curve); return Number(x) / Number(y); };
export const progressBps = ({ goal, reserve }) => Number((reserve * BPS) / goal);

const impact = (paid, fair) => (fair > 0n ? Math.max(0, Number(((fair - paid) * BPS) / fair)) : 0);

/**
 * What `value` buys. A purchase that reaches the goal costs less than was sent, and the rest comes back.
 * @param {{ goal: bigint, reserve: bigint, sold: bigint }} curve
 * @param {bigint} value
 * @returns {{ tokens: bigint, cost: bigint, fee: bigint, back: bigint, moves: boolean, impactBps: number } | null}
 */
export function quoteBuy(curve, value) {
  if (value <= 0n) return null;
  let cost = value;
  let fee = up(value * FEE, BPS);
  let net = value - fee;
  const missing = curve.goal - curve.reserve;
  if (net > missing) {
    net = missing;
    cost = up(missing * BPS, BPS - FEE);
    fee = cost - missing;
  }
  const [x, y] = sides(curve);
  const tokens = (y * net) / (x + net);
  if (tokens === 0n) return null;
  return { tokens, cost, fee, back: value - cost, moves: missing - net <= curve.goal / 1_000_000n, impactBps: impact(tokens, (y * net) / x) };
}

/**
 * Null when nobody could hold that many.
 * @param {{ goal: bigint, reserve: bigint, sold: bigint }} curve
 * @param {bigint} tokens
 * @returns {{ qms: bigint, fee: bigint, impactBps: number } | null}
 */
export function quoteSell(curve, tokens) {
  if (tokens <= 0n || tokens > curve.sold) return null;
  const [x, y] = sides(curve);
  const gross = (x * tokens) / (y + tokens);
  const fee = up(gross * FEE, BPS);
  const qms = gross - fee;
  return qms > 0n ? { qms, fee, impactBps: impact(gross, (x * tokens) / y) } : null;
}

/**
 * The limit the contract expects for a purchase: tokens for the whole amount sent, even if it is cut short.
 * @returns {bigint}
 */
export const leastTokens = ({ tokens, cost, back }, slippageBps) => (tokens * (cost + back) * (BPS - BigInt(slippageBps))) / (cost * BPS);
