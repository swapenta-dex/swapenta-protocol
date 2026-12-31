"use client";
import Link from "next/link";
import { usePools } from "@/lib/data";
import { amount, percent } from "@/lib/format";
import { explorer, tokenAt } from "@/lib/network";
import { Coin } from "./TokenField";

export function PoolList() {
  const { data, isPending, isError, refetch } = usePools();
  if (isError && !data) return <p className="note">The network did not answer. <button className="quiet" onClick={() => refetch()}>Try again</button></p>;
  if (isPending) return <p className="note">Loading pools</p>;
  const open = data.filter((p) => p.supply > 0n);
  if (!open.length) return <p className="note">No pools are open yet. <Link href="/liquidity">Create the first one</Link></p>;
  return (
    <ul className="pools">
      {open.map((p) => {
        const [x, y] = [tokenAt(p.token0)!, tokenAt(p.token1)!];
        const [t0, t1, r0, r1] = x.symbol === "tUSD" ? [y, x, p.reserve1, p.reserve0] : [x, y, p.reserve0, p.reserve1];
        const query = `a=${t0.symbol}&b=${t1.symbol}`;
        return (
          <li key={p.address}>
            <h2><Coin token={t0} /><Coin token={t1} /> {t0.symbol} and {t1.symbol}</h2>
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
