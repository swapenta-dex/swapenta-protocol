import type { Metadata } from "next";
import { Suspense } from "react";
import { ImportToken } from "@/components/ImportToken";

export const metadata: Metadata = { title: "Import a token" };
export default function Page() {
  return <div className="narrow"><Suspense fallback={<section className="card"><h1>Import a token</h1><p role="status">Loading</p></section>}><ImportToken /></Suspense></div>;
}
