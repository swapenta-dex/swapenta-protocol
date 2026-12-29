import type { Hex } from "viem";

/** Transactions sent from this device, so one is still listed if the page closes before the explorer knows it. */
export type Recent = { hash: Hex; title: string; user: string; time: number };
const KEY = "swapenta:recent";

export function recent(user?: string): Recent[] {
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "[]") as Recent[];
    return user ? all.filter((r) => r.user.toLowerCase() === user.toLowerCase()) : all;
  } catch {
    return [];
  }
}
export function remember(entry: Omit<Recent, "time">) {
  try {
    localStorage.setItem(KEY, JSON.stringify([{ ...entry, time: Math.floor(Date.now() / 1000) }, ...recent()].slice(0, 30)));
  } catch {}
}
export function forget() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}
