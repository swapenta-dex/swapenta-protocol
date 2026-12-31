import type { Metadata } from "next";
import { Suspense } from "react";
import { LiquidityCard } from "@/components/LiquidityCard";

export const metadata: Metadata = { title: "Liquidity" };
export default function Page() {
  return <div className="narrow"><Suspense fallback={<section className="panel"><header><h1>Liquidity</h1></header><p className="note" role="status">Loading</p></section>}><LiquidityCard /></Suspense></div>;
}
