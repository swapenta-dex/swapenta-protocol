// Invented prices for tests only: a pure function of time that moves roughly like a coin.
const START = 20; // seconds, the fastest movement
const LAYERS = 19; // each twice as slow as the one before, up to about two months

/** Repeatable number from -1 to 1. */
function noise(seed, layer, n) {
  let h = Math.imul(seed ^ Math.imul(layer + 1, 0x9e3779b1), 0x85ebca6b) ^ Math.imul(n, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 0x7fffffff - 1;
}

export function demoPrice({ seed, base, daily }, time) {
  let sum = 0;
  for (let layer = 0, period = START; layer < LAYERS; layer++, period *= 2) {
    const n = Math.floor(time / period);
    const x = time / period - n;
    sum += (noise(seed, layer, n) * (1 - x) + noise(seed, layer, n + 1) * x) * Math.sqrt(period / 86_400);
  }
  return base * Math.exp(sum * daily);
}

export function demoFeed(markets) {
  const demo = Object.fromEntries(markets.map((m) => [m.id, m.demo]));
  return {
    price: (id, time) => BigInt(Math.round(demoPrice(demo[id], time) * 1e6)),
    /** Billionths per hour, constant within an hour: between -0.004% and +0.006%. */
    funding: (id, time) => Math.round((noise(demo[id].seed + 500, 0, Math.floor(time / 3_600)) + 0.2) * 50_000),
  };
}
