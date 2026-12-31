import { Suspense } from "react";
import type { Metadata } from "next";
import { SwapCard } from "@/components/SwapCard";

export const metadata: Metadata = { title: "Swap" };
export default function Page() {
  return <div className="narrow"><Suspense><SwapCard /></Suspense></div>;
}
