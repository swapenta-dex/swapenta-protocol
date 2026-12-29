import { sizeText } from "@/lib/perps";
import type { Fill, PendingOrder } from "@/lib/perps/venue";

export const word = (side: string) => (side === "long" ? "Long" : "Short");
export const pendingText = (o: PendingOrder, now: number) =>
  `${o.kind === "open" ? "Opening" : "Closing"} ${o.side} ${o.market}. Fills at the next block, in ${Math.max(0, o.at - now)} s.`;

export const verbs: Record<Fill["action"], (f: Fill) => string> = {
  opened: (f) => `Opened ${f.side} ${sizeText(f.size)} ${f.market}`,
  closed: (f) => `Closed ${f.side} ${sizeText(f.size)} ${f.market}`,
  profit: (f) => `Take profit closed ${f.side} ${sizeText(f.size)} ${f.market}`,
  stop: (f) => `Stop loss closed ${f.side} ${sizeText(f.size)} ${f.market}`,
  liquidated: (f) => `Liquidated ${f.side} ${sizeText(f.size)} ${f.market}`,
  cancelled: (f) => `Cancelled ${f.side} ${f.market}, price moved past your limit`,
};
