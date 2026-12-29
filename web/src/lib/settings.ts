"use client";
import { useSyncExternalStore } from "react";

const limits = { slippage: { start: 50, min: 1, max: 5_000 }, deadline: { start: 20, min: 1, max: 180 } } as const;
type Name = keyof typeof limits;
const listeners = new Set<() => void>();

function read(name: Name): number {
  const { start, min, max } = limits[name];
  try {
    const value = Number(localStorage.getItem(`swapenta:${name}`) ?? start);
    return Number.isInteger(value) && value >= min && value <= max ? value : start;
  } catch {
    return start;
  }
}
function use(name: Name): [number, (value: number) => void] {
  const value = useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => read(name), () => limits[name].start);
  return [value, (next) => {
    try {
      localStorage.setItem(`swapenta:${name}`, String(next));
    } catch {}
    listeners.forEach((l) => l());
  }];
}

/** Hundredths of a percent, remembered on this device. */
export const useSlippage = () => use("slippage");
/** Minutes, remembered on this device. */
export const useDeadline = () => use("deadline");
export const settings = { deadline: () => read("deadline") };
