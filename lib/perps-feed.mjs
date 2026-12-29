// Turns published market data into what the perps rules and the chart need. No network access here.

/** Prices as they became known. Between two updates the older one stands. */
export function priceFeed() {
  const known = {}; // market -> [[seconds, price]], oldest first
  const upTo = (list, time) => {
    let [low, high] = [0, list.length];
    while (low < high) {
      const middle = (low + high) >> 1;
      if (list[middle][0] <= time) low = middle + 1;
      else high = middle;
    }
    return low;
  };
  return {
    add(market, points) {
      const all = new Map([...(known[market] ?? []), ...points]);
      known[market] = [...all].sort((a, b) => a[0] - b[0]);
    },
    points: (market) => known[market] ?? [],
    /** With 6 decimals. Before the first known price, that first price. */
    price(market, time) {
      const list = known[market];
      if (!list?.length) throw new Error(`No price for ${market}`);
      return BigInt(Math.round(list[Math.max(0, upTo(list, time) - 1)][1] * 1e6));
    },
    funding: demoFunding,
  };
}

/** An invented hourly rate in billionths, from -0.004% to +0.006%. A pretend venue has no real imbalance to measure. */
export function demoFunding(market, time) {
  let h = Math.floor(time / 3_600);
  for (const letter of market) h = Math.imul(h ^ letter.charCodeAt(0), 0x5bd1e995) ^ (h >>> 13);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  return Math.round((((h ^ (h >>> 12)) >>> 0) / 0xffffffff) * 100_000) - 40_000;
}

/**
 * Candles of `seconds` from published ones of `span` seconds, plus the price updates since the last of them.
 * Rows are [close time in ms, open, high, low, close]. A first candle that would be missing its start is dropped.
 */
export function buildCandles(rows, span, seconds, points) {
  const out = [];
  const put = (time, open, high, low, close) => {
    const start = Math.floor(time / seconds) * seconds;
    const last = out[out.length - 1];
    if (last?.time === start) Object.assign(last, { high: Math.max(last.high, high), low: Math.min(last.low, low), close });
    else out.push({ time: start, open, high, low, close });
  };
  const firstWhole = rows.findIndex(([end]) => (end / 1000 - span) % seconds === 0);
  let covered = 0;
  for (const [end, open, high, low, close] of firstWhole < 0 ? [] : rows.slice(firstWhole)) {
    covered = end / 1000;
    put(covered - span, open, high, low, close);
  }
  for (const [time, price] of points) {
    if (time < covered) continue;
    const last = out[out.length - 1];
    // A new candle opens where the previous one closed, so the chart has no false gaps.
    const open = last && Math.floor(time / seconds) * seconds > last.time ? last.close : price;
    put(time, open, Math.max(open, price), Math.min(open, price), price);
  }
  return out;
}
