"use client";
import Link from "next/link";
import { usePools } from "@/lib/data";
import { amount, percent, shortAddress } from "@/lib/format";
import { explorer, idOf, tokenAt, unit } from "@/lib/network";
import { PoolsWaiting } from "./LiveChain";
import { Coin } from "./TokenField";

export function PoolList() {
  const pools = usePools();
  if (!pools.data) return <PoolsWaiting pools={pools} />;
  const open = pools.data.filter((p) => p.supply > 0n);
  if (!open.length) return <p className="note">No pools are open yet. <Link href="/liquidity">Create the first one</Link></p>;
  return (
    <ul className="pools">
      {open.map((p) => {
        const [x, y] = [tokenAt(p.token0)!, tokenAt(p.token1)!];
        const [t0, t1, r0, r1] = x.address === unit?.address ? [y, x, p.reserve1, p.reserve0] : [x, y, p.reserve0, p.reserve1];
        const query = `a=${idOf(t0)}&b=${idOf(t1)}`;
        const made = [t0, t1].find((t) => t.created);
        return (
          <li key={p.address}>
            <h2><Coin token={t0} /><Coin token={t1} /> {t0.symbol} and {t1.symbol}</h2>
            {made && <p className="made">Created by a user, not reviewed. Address {shortAddress(made.address)}</p>}
            <dl>
              <div><dt>In the pool</dt><dd>{amount(r0, t0.decimals)} {t0.symbol}<br />{amount(r1, t1.decimals)} {t1.symbol}</dd></div>
              <div><dt>Your share</dt><dd>{p.shares ? percent(Number((p.shares * 1_000_000n) / p.supply) / 100) : "None"}</dd></div>
            </dl>
            <p><Link href={`/liquidity?${query}`}>Add</Link>{p.shares > 0n && <Link href={`/liquidity?${query}&remove`}>Remove</Link>}<a href={explorer("address", p.address)} target="_blank" rel="noreferrer">Contract</a></p>
          </li>
        );
      })}
    </ul>
  );
}
