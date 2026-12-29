"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { perpsRules } from "../network";
import { demoVenue } from "./demo";

/** The one place that picks a venue. A contract-backed one is added here once it exists and has been audited. */
export const venue = perpsRules && demoVenue(perpsRules);

const nothing = () => null;
export const useAccount = () => useSyncExternalStore(venue!.subscribe, venue!.account, nothing);

/** Seconds, ticking. Zero until the page runs in a browser, because the static page has no clock. */
export function useNow() {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Math.floor(Date.now() / 1000));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

const group = (value: number, digits: number) => value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
/** USDT, two places. Losses round away from zero so they are never understated. */
export const usd = (value: bigint) => {
  const cents = value < 0n ? -((-value + 9_999n) / 10_000n) : value / 10_000n;
  return group(Number(cents) / 100, 2);
};
export const signed = (value: bigint) => (value > 0n ? `+${usd(value)}` : usd(value));
export const priceText = (value: bigint, digits: number) => group(Number(value) / 1e6, digits);
export const sizeText = (size: bigint) => (Number(size) / 1e8).toLocaleString("en-US", { maximumSignificantDigits: 6 });
export const rateText = (rate: number) => `${rate > 0 ? "+" : ""}${(rate / 1e7).toFixed(4)}%`;
/** For input boxes: plain digits, no grouping. */
export const plain = (value: bigint, digits: number) => String(Number((Number(value) / 1e6).toFixed(digits)));
