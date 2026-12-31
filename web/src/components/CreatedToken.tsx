"use client";
import { useState, type ReactNode } from "react";
import type { Address } from "viem";
import { useCreatedInfo, type CreatedInfo } from "@/lib/created";
import { amount, percent, shortAddress } from "@/lib/format";
import { explorer, type Token } from "@/lib/network";

const part = (value: bigint, whole: bigint) => (whole ? percent(Number((value * 1_000_000n) / whole) / 100) : "0.00%");

/** The full address, always. Two tokens can share a name, never an address. */
export function Address({ value }: { value: Address }) {
  const [state, setState] = useState("Copy");
  return (
    <span className="full-address"><code>{value}</code>
      <button className="quiet" aria-live="polite" onClick={() => navigator.clipboard.writeText(value).then(() => setState("Copied"), () => setState("Copying was blocked"))}>{state}</button>
      <a href={explorer("address", value)} target="_blank" rel="noreferrer">Explorer</a>
    </span>
  );
}

/** What the chain says about who holds the token and its pools. */
export function CreatedFacts({ info }: { info: CreatedInfo }) {
  const { token, creator, supply, held, pools } = info;
  return (
    <>
    <dl className="facts-list">
      <div><dt>Address</dt><dd><Address value={token.address} /></dd></div>
      <div><dt>Created by wallet</dt><dd><a href={explorer("address", creator)} target="_blank" rel="noreferrer">{shortAddress(creator)}</a></dd></div>
      <div><dt>Supply, fixed</dt><dd>{amount(supply, token.decimals)}</dd></div>
      <div><dt>Held by that wallet only</dt><dd>{part(held, supply)}</dd></div>
      {pools.length === 0 && <div><dt>Pools with tUSD or QMS</dt><dd>None</dd></div>}
      {pools.map((p) => <div key={p.address}><dt>{p.partner.symbol} pool, share of that wallet only</dt><dd>{part(p.creatorShares, p.supply)}</dd></div>)}
    </dl>
    <p>These shares count only the wallet {shortAddress(creator)}. They are not the total the creator owns: more can sit in other wallets, so a low number does not mean the token is safe.</p>
    </>
  );
}

/** Shown wherever a created token is traded or pooled. */
export function CreatedNotice({ token, children }: { token: Token; children?: ReactNode }) {
  const info = useCreatedInfo(token.address);
  const found = info.data?.found === "created" ? info.data : null;
  return (
    <section className="made-notice" aria-label={`About ${token.symbol}`}>
      <p><b>{token.symbol} was created by a user.</b> Swapenta has not reviewed it. Its creator can sell what they hold, or withdraw their liquidity, at any time.</p>
      {found ? <CreatedFacts info={found} /> : <><Address value={token.address} /><p>{info.isError ? "The share of the creator's wallet could not be read." : "Reading the share of the creator's wallet"}</p></>}
      {children}
    </section>
  );
}
