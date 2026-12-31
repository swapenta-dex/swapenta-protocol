import type { Metadata } from "next";
import Link from "next/link";
import { Emblem } from "@/components/Emblem";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <section className="hero">
      <Emblem />
      <h1>This page does not exist</h1>
      <p className="lead">The address may be mistyped, or the page may have moved. Your wallet and tokens are not affected.</p>
      <p className="actions"><Link className="button primary" href="/swap">Go to Swap</Link><Link className="button" href="/">Go to the home page</Link></p>
    </section>
  );
}
