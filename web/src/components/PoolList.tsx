"use client";
import Link from "next/link";
import { mayOpen } from "@repo/lib/markets.mjs";
import { usePools, type Pool } from "@/lib/data";
import { amount, percent, shortAddress } from "@/lib/format";
import { explorer, idOf, native, tokenAt, tokens, unitOf } from "@/lib/network";
import { PoolsWaiting } from "./LiveChain";
import { Coin } from "./TokenField";

const pairOf = (p: Pool) => [tokenAt(p.token0)!, tokenAt(p.token1)!] as const;
const isOld = (p: Pool) => pairOf(p).some((t) => t.retired);

export function PoolList() {
  const pools = usePools();
  if (!pools.data) return <PoolsWaiting pools={pools} />;
  const open = pools.data.filter((p) => p.supply > 0n);
  const has = (address: string) => open.some((p) => pairOf(p).some((t) => t.address === address));
  const closed = tokens.filter((t) => t.market === "new" && mayOpen(t, native) && !has(t.address));
  const old = open.filter(isOld);
  return (
    <div className="stack roomy">
      <ul className="pools">
        {open.filter((p) => !isOld(p)).map((p) => <Row key={p.address} p={p} />)}
        {closed.map((t) => (
          <li key={t.address}>
            <h2><Coin token={native} /><Coin token={t} /> {native.symbol} and {t.symbol}</h2>
            <p className="note">Not open yet. It holds no liquidity.</p>
            <p><Link href={`/liquidity?a=${native.symbol}&b=${t.symbol}`}>Open this pool</Link></p>
          </li>
        ))}
      </ul>
      {old.length > 0 && (
        <section>
          <h2 className="part">Old pools</h2>
          <p className="note">These pools hold the first Swapenta test tokens. They still work, nothing was moved, and you can withdraw at any time.</p>
          <ul className="pools">{old.map((p) => <Row key={p.address} p={p} />)}</ul>
        </section>
      )}
    </div>
  );
}

function Row({ p }: { p: Pool }) {
  const [x, y] = pairOf(p);
  const [t0, t1, r0, r1] = y.native || (!x.native && x.address === unitOf.old?.address) ? [y, x, p.reserve1, p.reserve0] : [x, y, p.reserve0, p.reserve1];
  const query = `a=${idOf(t0)}&b=${idOf(t1)}`;
  const made = [t0, t1].find((t) => t.created);
  const outside = [t0, t1].find((t) => t.issuer);
  return (
    <li>
      <h2><Coin token={t0} /><Coin token={t1} /> {t0.symbol} and {t1.symbol}</h2>
      {made && <p className="made">Created by a user, not reviewed. Address {shortAddress(made.address)}</p>}
      {outside && <p className="muted">{outside.symbol} is an outside test token that one wallet can mint without limit</p>}
      <dl>
        <div><dt>In the pool</dt><dd>{amount(r0, t0.decimals)} {t0.symbol}<br />{amount(r1, t1.decimals)} {t1.symbol}</dd></div>
        <div><dt>Your share</dt><dd>{p.shares ? percent(Number((p.shares * 1_000_000n) / p.supply) / 100) : "None"}</dd></div>
      </dl>
      <p><Link href={`/liquidity?${query}`}>Add</Link>{p.shares > 0n && <Link href={`/liquidity?${query}&remove`}>Remove</Link>}<a href={explorer("address", p.address)} target="_blank" rel="noreferrer">Contract</a></p>
    </li>
  );
}
