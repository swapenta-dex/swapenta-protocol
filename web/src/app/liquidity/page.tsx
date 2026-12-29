import type { Metadata } from "next";
import { Suspense } from "react";
import { LiquidityCard } from "@/components/LiquidityCard";

export const metadata: Metadata = { title: "Liquidity" };
export default function Page() {
  return <div className="narrow"><Suspense><LiquidityCard /></Suspense></div>;
}
