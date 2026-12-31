// Rules for tokens that users create. The same limits are in SwapentaTokenCreator; the refused names are ours alone,
// because the contract accepts them. No network access here.
export const MAX_SUPPLY = 10n ** 15n;
export const DECIMALS = 18;

const COINS = ["BTC", "ETH", "USDT", "USDC", "BNB", "SOL", "XRP", "DOGE", "ADA", "TRX", "TON", "AVAX", "SHIB", "DOT", "LINK", "BCH", "LTC", "NEAR", "UNI", "DAI", "PEPE",
  "ICP", "ETC", "APT", "SUI", "ATOM", "XLM", "XMR", "OKB", "CRO", "ARB", "OP", "MATIC", "POL", "FIL", "HBAR", "VET", "MKR", "AAVE", "BUSD", "TUSD", "FDUSD", "PYUSD", "USDE",
  "USDS", "USD1", "WCT", "BGB", "WLD", "TAO", "HYPE", "TRUMP", "USD", "EUR", "GBP", "JPY", "PAXG", "XAUT", "CAKE", "BASE", "CRV", "LDO", "ENA", "ONDO", "BONK", "WIF"];
const OURS = ["QMS", "SWAPENTA", "SWPT", "QWAP", "QUANTA"];
const NAMES = ["bitcoin", "ethereum", "tether", "usdcoin", "binance", "solana", "ripple", "dogecoin", "cardano", "swapenta", "qmsnetwork", "metamask", "coinbase", "official", "verified", "audited", "guaranteed"];

/** One spelling for characters that look alike, so US0T and USDT, or B1TC0IN and BITCOIN, compare as intended. */
const shape = (text) => text.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/[0D]/g, "O").replace(/[1L]/g, "I").replace(/5/g, "S").replace(/8/g, "B").replace(/3/g, "E").replace(/4/g, "A").replace(/7/g, "T").replace(/2/g, "Z").replace(/6/g, "G").replace(/VV/g, "W");

/** Why this name and symbol could pass for something they are not, or null. `listed` are the symbols the app already uses. */
export function misleading(name, symbol, listed = []) {
  const known = new Set([...COINS, ...OURS, ...listed].map(shape));
  const s = shape(symbol);
  const bare = s.replace(/^(ST|T|W)/, ""); // tBTC, WETH and stETH stand for the coin as well
  if (known.has(s) || (bare.length >= 3 && known.has(bare))) return `${symbol} looks like a known coin or a token on Swapenta. Choose another symbol.`;
  const n = shape(name);
  const word = NAMES.find((x) => n.includes(shape(x)));
  if (word || known.has(n)) return "This name suggests a known coin, or a review that has not happened. Choose another name.";
  return null;
}

export function nameProblem(name) {
  if (!name) return "Enter a name";
  if (name.length > 32) return "Use at most 32 characters";
  if (!/^[A-Za-z0-9 ]+$/.test(name)) return "Use only English letters, digits and spaces";
  if (/^ | $|  /.test(name)) return "Remove the extra spaces";
  return null;
}
export function symbolProblem(symbol) {
  if (!symbol) return "Enter a symbol";
  if (!/^[A-Za-z0-9]+$/.test(symbol)) return "Use only English letters and digits, without spaces";
  if (symbol.length < 2 || symbol.length > 10) return "Use 2 to 10 characters";
  return null;
}
export function supplyProblem(supply) {
  if (!supply) return "Enter a supply";
  if (!/^\d{1,40}$/.test(supply)) return "Use a whole number";
  if (BigInt(supply) === 0n) return "The supply must be at least 1";
  if (BigInt(supply) > MAX_SUPPLY) return "The most is 1,000,000,000,000,000";
  return null;
}

const low = (a) => a.toLowerCase();

/**
 * A route may start or end at a created token, never pass through one. Someone who only trades listed tokens is
 * then never affected by what other people create.
 */
export const poolsFor = (pools, isCreated, from, to) =>
  pools.filter((p) => [p.token0, p.token1].every((t) => !isCreated(t) || low(t) === low(from) || low(t) === low(to)));

/** Pools of listed tokens only. Prices, totals and statistics start from these, so a created token cannot move them. */
export const listedPools = (pools, isCreated) => pools.filter((p) => !isCreated(p.token0) && !isCreated(p.token1));

/** Adds a price for each created token, from its deepest pool against a listed token. */
export function withCreatedPrices(prices, pools, isCreated, decimals) {
  const out = { ...prices };
  const depth = {};
  for (const p of pools) {
    const [c, own, other, theirs] = isCreated(p.token0) ? [p.token0, p.reserve0, p.token1, p.reserve1] : [p.token1, p.reserve1, p.token0, p.reserve0];
    if (!isCreated(c) || isCreated(other) || own === 0n || prices[low(other)] === undefined) continue;
    const value = (Number(theirs) / 10 ** decimals[low(other)]) * prices[low(other)];
    if (value <= (depth[low(c)] ?? 0)) continue;
    depth[low(c)] = value;
    out[low(c)] = value / (Number(own) / 10 ** decimals[low(c)]);
  }
  return out;
}

/** The app opens new pools only against tUSD and QMS. The factory itself accepts any pair. */
export const mayOpenPool = (a, b, partners) => low(a) !== low(b) && [a, b].some((t) => partners.map(low).includes(low(t)));

/** Tokens kept on this device. Anything damaged, renamed or refused by the rules above is dropped. */
export function readSaved(text, listed = []) {
  let saved;
  try {
    saved = JSON.parse(text ?? "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(saved)) return [];
  const seen = new Set();
  return saved.flatMap((t) => {
    if (typeof t?.address !== "string" || !/^0x[0-9a-fA-F]{40}$/.test(t.address) || typeof t.name !== "string" || typeof t.symbol !== "string") return [];
    if (nameProblem(t.name) || symbolProblem(t.symbol) || misleading(t.name, t.symbol, listed) || seen.has(low(t.address))) return [];
    seen.add(low(t.address));
    return [{ address: t.address, name: t.name, symbol: t.symbol, decimals: DECIMALS, created: true }];
  }).slice(0, 50);
}
