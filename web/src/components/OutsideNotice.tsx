"use client";
import type { ReactNode } from "react";
import { shortAddress } from "@/lib/format";
import { explorer, type Token } from "@/lib/network";
import { Address } from "./CreatedToken";

/** Shown wherever a token that Swapenta did not make is traded or pooled. It must never call such a token safe. */
export function OutsideNotice({ tokens, children }: { tokens: (Token | undefined)[]; children?: ReactNode }) {
  const outside = tokens.flatMap((t) => (t?.issuer ? [t] : []));
  if (!outside.length) return null;
  const names = new Intl.ListFormat("en").format(outside.map((t) => t.symbol));
  const many = outside.length > 1;
  return (
    <section className="outside" aria-label={`About ${names}`}>
      <p><b>{names} {many ? "are test tokens" : "is a test token"} from outside Swapenta.</b> {many ? "They are not the real coins" : "It is not the real coin"}, {many ? "have" : "has"} no value, and we found no official confirmation of {many ? "them" : "it"}. One wallet can create any amount at any time, which can empty {many ? "their pools" : "its pool"}.</p>
      <details>
        <summary>{many ? "Addresses" : "Address"} and issuer</summary>
        {outside.map((t) => <div key={t.address}><b>{t.symbol}</b><Address value={t.address} /></div>)}
        <p>Issuer: <a href={explorer("address", outside[0].issuer!)} target="_blank" rel="noreferrer">{shortAddress(outside[0].issuer!)}</a></p>
      </details>
      {children}
    </section>
  );
}
