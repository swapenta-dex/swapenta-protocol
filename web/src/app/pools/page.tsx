import type { Metadata } from "next";
import Link from "next/link";
import { PoolList } from "@/components/PoolList";

export const metadata: Metadata = { title: "Pools" };
export default function Page() {
  return (
    <div className="wide">
      <header className="page-head"><h1>Pools</h1><Link className="button" href="/liquidity">Add liquidity</Link></header>
      <PoolList />
    </div>
  );
}
