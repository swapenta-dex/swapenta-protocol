import { advance, newAccount, placeOrder, setTriggers } from "@repo/lib/perps.mjs";
import { buildCandles, priceFeed } from "@repo/lib/perps-feed.mjs";
import type { Account, Candle, PerpsRules, PerpsVenue, Quote } from "./venue";

const KEY = "swapenta:perps-demo-2";
const POLL = 60; // seconds; the free source updates about once a minute and allows only a few calls
const LATE = 300; // a price older than this is not traded on
const seconds = () => Math.floor(Date.now() / 1000);

type Coin = { id: string; current_price: number; price_change_percentage_24h: number; high_24h: number; low_24h: number; last_updated: string };
type Row = [number, number, number, number, number];
const sources = { 1800: { days: 1, span: 1800 }, 3600: { days: 1, span: 1800 }, 14400: { days: 30, span: 14400 }, 86400: { days: 30, span: 14400 } } as const;

/** Real prices, pretend money: the account lives in this browser and never touches the wallet or the network. */
export function demoVenue(rules: PerpsRules): PerpsVenue {
  const feed = priceFeed();
  const listeners = new Set<() => void>();
  const quotes: Record<string, Quote> = {};
  let current: Account | null = null;
  let saved = "";
  let timer: ReturnType<typeof setInterval> | undefined;
  let polled = 0; // last attempt
  let fetched = 0; // last success
  let polling = false;

  async function ask<T>(path: string): Promise<T> {
    const response = await fetch(`${rules.prices.api}${path}`, { signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new Error(`Price source answered ${response.status}`);
    return response.json();
  }

  /** Positions are settled only with prices known for the whole time that passed, so a gap is filled before `fetched` moves. */
  async function poll() {
    polling = true;
    polled = seconds();
    try {
      const coins = await ask<Coin[]>(`/coins/markets?vs_currency=usd&precision=full&ids=${rules.markets.map((m) => m.coin).join()}`);
      const account = load();
      const gap = seconds() - Math.max(account.time, fetched);
      if (gap > LATE) {
        const days = gap < 82_800 ? 1 : Math.min(90, Math.ceil(gap / 86_400) + 1);
        for (const m of rules.markets) {
          if (![...account.positions, ...account.orders].some((x) => x.market === m.id)) continue;
          const { prices } = await ask<{ prices: [number, number][] }>(`/coins/${m.coin}/market_chart?vs_currency=usd&days=${days}`);
          feed.add(m.id, prices.map(([ms, price]) => [Math.floor(ms / 1000), price]));
        }
      }
      for (const m of rules.markets) {
        const coin = coins.find((c) => c.id === m.coin);
        if (!coin || !(coin.current_price > 0)) throw new Error(`No price for ${m.id}`);
        const time = Math.floor(Date.parse(coin.last_updated) / 1000);
        const units = (x: number) => BigInt(Math.round(x * 1e6));
        feed.add(m.id, [[time, coin.current_price]]);
        quotes[m.id] = { price: units(coin.current_price), change: coin.price_change_percentage_24h ?? 0, high: units(Math.max(coin.high_24h, coin.current_price)), low: units(Math.min(coin.low_24h, coin.current_price)), time };
      }
      fetched = seconds();
    } catch {} // `paused` tells the trader, and the next poll tries again
    polling = false;
    tick();
  }
  const paused = () => {
    if (!fetched) return polled && !polling ? "Prices are not loading. Trying again" : "Loading prices";
    const oldest = Math.min(...Object.values(quotes).map((q) => q.time));
    return seconds() - fetched > POLL * 2 || seconds() - oldest > LATE ? "Prices are delayed, so trading is paused" : null;
  };
  function tick() {
    if (!polling && !document.hidden && seconds() - polled >= POLL) void poll();
    if (!paused()) update();
  }

  // Another tab may have traded, so storage is read before every change.
  function load(): Account {
    try {
      const text = localStorage.getItem(KEY);
      if (text && text === saved && current) return current;
      if (text) {
        const account = JSON.parse(text, (_, v) => (typeof v === "string" && /^-?\d+n$/.test(v) ? BigInt(v.slice(0, -1)) : v)) as Account;
        if (account.version === 1 && typeof account.balance === "bigint" && account.positions.every((p) => rules.markets.some((m) => m.id === p.market))) return account;
      } else if (current && !saved) return current; // storage is blocked: keep it in memory
    } catch {
      if (current) return current;
    }
    return newAccount(rules, seconds()) as Account;
  }
  function update(change: (account: Account) => Account = (a) => a) {
    const before = load();
    const next = change(paused() ? before : (advance(before, seconds(), feed, rules) as Account));
    if (next === current) return;
    current = next;
    try {
      const text = JSON.stringify(next, (_, v) => (typeof v === "bigint" ? `${v}n` : v));
      localStorage.setItem(KEY, text);
      saved = text;
    } catch {}
    listeners.forEach((l) => l());
  }

  const history = new Map<string, { at: number; rows: Promise<Row[]> }>();
  function rowsOf(coin: string, days: number) {
    const key = `${coin}:${days}`;
    const held = history.get(key);
    if (held && seconds() - held.at < 600) return held.rows;
    const rows = ask<Row[]>(`/coins/${coin}/ohlc?vs_currency=usd&days=${days}`);
    const entry = { at: seconds(), rows: held ? rows.catch(() => held.rows) : rows };
    rows.catch(() => (entry.at = seconds() - 570)); // ask again in half a minute
    history.set(key, entry);
    return entry.rows;
  }
  const built = new Map<string, { from: Row[]; until: number; list: Candle[] }>();

  return {
    kind: "demo",
    rules,
    frames: [["30m", 1_800], ["1h", 3_600], ["4h", 14_400], ["1D", 86_400]],
    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1) {
        queueMicrotask(() => {
          current = load();
          listeners.forEach((l) => l());
          tick();
        });
        timer = setInterval(tick, 1000);
      }
      return () => {
        listeners.delete(listener);
        if (!listeners.size) clearInterval(timer);
      };
    },
    account: () => current,
    quote: (market) => quotes[market] ?? null,
    paused,
    funding: feed.funding,
    async candles(market, size) {
      const { days, span } = sources[size as keyof typeof sources];
      const from = await rowsOf(rules.markets.find((m) => m.id === market)!.coin, days);
      const points = feed.points(market);
      const until = points[points.length - 1]?.[0] ?? 0;
      const held = built.get(`${market}:${size}`);
      if (held?.from === from && held.until === until) return held.list;
      const list = buildCandles(from, span, size, points) as Candle[];
      built.set(`${market}:${size}`, { from, until, list });
      return list;
    },
    submit: async (order) => {
      if (!paused()) update((a) => placeOrder(a, order, Date.now() / 1000, rules) as Account);
    },
    setTriggers: async (id, triggers) => {
      if (!paused()) update((a) => setTriggers(a, id, triggers) as Account);
    },
    reset: () => update(() => newAccount(rules, seconds()) as Account),
  };
}
