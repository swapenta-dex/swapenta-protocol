"use client";
import { useQuery } from "@tanstack/react-query";

/** The real coin each test token is named after. QMS and tUSD have no market price, so they are not listed. */
export const realCoins: Record<string, { id: string; symbol: string }> = {
  tUSDT: { id: "tether", symbol: "USDT" },
  tUSDC: { id: "usd-coin", symbol: "USDC" },
  tETH: { id: "ethereum", symbol: "ETH" },
  tBTC: { id: "bitcoin", symbol: "BTC" },
};
const LATE = 15 * 60; // seconds; an older price is hidden rather than shown as current
type Market = { source: string; link: string; prices: Record<string, number> };
const coins = Object.entries(realCoins);

async function read(url: string) {
  const answer = await fetch(url, { signal: AbortSignal.timeout(8_000) });
  if (!answer.ok) throw new Error(`Prices are unavailable (${answer.status})`);
  return answer.json();
}

async function fromCoinGecko(): Promise<Market> {
  const ids = coins.map(([, c]) => c.id).join(",");
  const data = await read(`https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd&include_last_updated_at=true`);
  const now = Date.now() / 1000;
  const prices = Object.fromEntries(coins.map(([token, { id }]) => {
    const { usd, last_updated_at: at = 0 } = data[id] ?? {};
    if (!(usd > 0) || now - at > LATE) throw new Error("A price is missing or old");
    return [token, usd as number];
  }));
  return { source: "CoinGecko", link: "https://www.coingecko.com", prices };
}

async function fromCoinbase(): Promise<Market> {
  const prices = Object.fromEntries(await Promise.all(coins.map(async ([token, { symbol }]) => {
    const { data } = await read(`https://api.coinbase.com/v2/prices/${symbol}-USD/spot`);
    const usd = Number(data?.amount);
    if (!(usd > 0) || data.base !== symbol || data.currency !== "USD") throw new Error("A price is missing");
    return [token, usd] as const;
  })));
  return { source: "Coinbase", link: "https://www.coinbase.com", prices };
}

/** Real prices in US dollars, for reference only. Swaps always use pool prices. */
export function useMarketPrices() {
  return useQuery({
    queryKey: ["market-prices"],
    staleTime: 120_000,
    refetchInterval: (query) => (query.state.status === "error" ? 30_000 : 120_000),
    retry: false,
    // Both are free and limit how often one connection may ask, so the second covers for the first.
    queryFn: () => fromCoinGecko().catch(fromCoinbase),
  });
}

export const dollars = (value: number) => `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: value < 10 ? 4 : 2 })}`;
