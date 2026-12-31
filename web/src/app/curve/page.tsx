import { Suspense } from "react";
import type { Metadata } from "next";
import { CurveCard } from "@/components/CurveCard";

export const metadata: Metadata = { title: "Curve" };
export default function Page() {
  return <div className="narrow"><Suspense><CurveCard /></Suspense></div>;
}
