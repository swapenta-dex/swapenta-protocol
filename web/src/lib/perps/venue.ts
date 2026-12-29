/**
 * What the trading screen needs from a perps venue. The screen knows nothing else, so the demo can be replaced by a
 * venue that reads and calls contracts without changing it. Rules shared by both live in lib/perps.mjs.
 * docs/perps.md lists what each member maps to on chain.
 */
export type Side = "long" | "short";
export type Market = { id: string; name: string; maxLeverage: number; maintenanceBps: number; digits: number; coin: string };
export type PerpsRules = { mode: "demo"; quote: string; blockSeconds: number; startBalance: string; minOrder: string; feeBps: number; liquidationFeeBps: number; prices: { name: string; link: string; api: string }; markets: Market[] };
export type Triggers = { takeProfit?: bigint | null; stopLoss?: bigint | null };

export type OpenOrder = Triggers & { kind: "open"; market: string; side: Side; value: bigint; leverage: number; limit: bigint };
export type CloseOrder = { kind: "close"; market: string; side: Side; part: number; limit: bigint };
export type Position = { id: string; market: string; side: Side; size: bigint; entry: bigint; margin: bigint; funding: bigint; openedAt: number; takeProfit: bigint | null; stopLoss: bigint | null };
export type PendingOrder = (OpenOrder | CloseOrder) & { id: number; at: number; reserved: bigint };
export type Fill = { id: number; time: number; market: string; side: Side; action: "opened" | "closed" | "profit" | "stop" | "liquidated" | "cancelled"; size: bigint; price: bigint; result: bigint };
export type Account = { version: number; time: number; nextId: number; balance: bigint; positions: Position[]; orders: PendingOrder[]; history: Fill[] };
export type Candle = { time: number; open: number; high: number; low: number; close: number };

/** The latest published price. `change` is the percentage over 24 hours; `time` is when the source last updated it. */
export type Quote = { price: bigint; change: number; high: bigint; low: bigint; time: number };

export interface PerpsVenue {
  kind: "demo" | "onchain";
  rules: PerpsRules;
  /** Calls back whenever the account changes. Returns the function that stops it. */
  subscribe(listener: () => void): () => void;
  /** Null until it has loaded. The same object is returned until something changes. */
  account(): Account | null;
  /** Null until the first price has arrived. */
  quote(market: string): Quote | null;
  /** Why trading is paused, or null. Prices that stop updating must never be traded on. */
  paused(): string | null;
  /** Hourly funding rate in billionths. Positive means longs pay shorts. */
  funding(market: string, time: number): number;
  /** Chart intervals the source really publishes, as [label, seconds]. */
  frames: readonly (readonly [string, number])[];
  /** The same array is returned until something in it changes. */
  candles(market: string, seconds: number): Promise<Candle[]>;
  /** Resolves once the order is accepted for the next block, not when it fills. */
  submit(order: OpenOrder | CloseOrder): Promise<void>;
  setTriggers(position: string, triggers: Triggers): Promise<void>;
  /** Demo only. */
  reset?(): void;
}
