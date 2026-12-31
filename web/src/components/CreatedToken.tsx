"use client";
import Link from "next/link";
import { progressBps } from "@repo/lib/curve.mjs";
import { Fragment, useState, type ReactNode } from "react";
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
  const { token, creator, supply, held, curve, pools } = info;
  return (
    <>
    <dl className="facts-list">
      <div><dt>Address</dt><dd><Address value={token.address} /></dd></div>
      <div><dt>Created by wallet</dt><dd><a href={explorer("address", creator)} target="_blank" rel="noreferrer">{shortAddress(creator)}</a></dd></div>
      <div><dt>Supply, fixed</dt><dd>{amount(supply, token.decimals)}</dd></div>
      <div><dt>At the start</dt><dd>{curve ? "All of it went to the curve" : "All of it went to that wallet"}</dd></div>
      {curve && <div><dt>Now</dt><dd>{curve.moved ? "In its QMS pool, for good" : `On its curve, ${percent(progressBps(curve))} of the goal`}</dd></div>}
      <div><dt>Held by that wallet only</dt><dd>{part(held, supply)}</dd></div>
      {pools.length === 0 && <div><dt>Pools with tUSD or QMS</dt><dd>None</dd></div>}
      {pools.map((p) => <Fragment key={p.address}><div><dt>{p.partner.symbol} pool, share of that wallet only</dt><dd>{part(p.creatorShares, p.supply)}</dd></div>{curve && p.partner.native && <div><dt>{p.partner.symbol} pool, locked forever</dt><dd>{part(p.locked, p.supply)}</dd></div>}</Fragment>)}
    </dl>
    <p>These shares count only the wallet {shortAddress(creator)}. They are not the total the creator owns: more can sit in other wallets, so a low number does not mean the token is safe.</p>
    </>
  );
}

/** Shown wherever a created token is traded or pooled. */
export function CreatedNotice({ token, onCurve, children }: { token: Token; /** Set on the curve page itself. */ onCurve?: boolean; children?: ReactNode }) {
  const info = useCreatedInfo(token.address);
  const found = info.data?.found === "created" ? info.data : null;
  return (
    <section className="made-notice" aria-label={`About ${token.symbol}`}>
      <p><b>{token.symbol} was created by a user.</b> Swapenta has not reviewed it. {found?.curve ? "Its creator received none at the start, but may have bought since, from this or other wallets. Anyone who holds a lot can sell at any time." : "Its creator can sell what they hold, or withdraw their liquidity, at any time."}</p>
      {found ? <CreatedFacts info={found} /> : <><Address value={token.address} /><p>{info.isError ? "The share of the creator's wallet could not be read." : "Reading the share of the creator's wallet"}</p></>}
      {!onCurve && found?.curve && !found.curve.moved && <p>It still trades on its curve, not in a QMS pool. <Link href={`/curve?token=${token.address}`}>Open its curve</Link></p>}
      {children}
    </section>
  );
}
