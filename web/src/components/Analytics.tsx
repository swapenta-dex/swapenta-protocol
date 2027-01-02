"use client";
import { listedPools } from "@repo/lib/created-tokens.mjs";
import { useState } from "react";
import { encodeFunctionData, parseAbi } from "viem";
import { dailyVolume, totals, valueOf } from "@repo/lib/activity.mjs";
import { pairAbi } from "@/generated/abis";
import { poolsIn, usePoolEvents, usePrices, type PoolEvent } from "@/lib/activity";
import { useBlocks, usePools, type Pool } from "@/lib/data";
import { amount, units } from "@/lib/format";
import { contracts, decimalsOf, isCreated, multicall3, operators, tokenAt, unitOf, type Market } from "@/lib/network";
import { useTx } from "@/lib/tx";
import { TxPanel } from "./TxPanel";
import { useConnected } from "./Wallet";

const worth = (raw: bigint, token: string, prices: Record<string, number>) => valueOf(raw, token, prices, decimalsOf) as number;

export function Analytics() {
  const pools = usePools();
  const events = usePoolEvents();
  const blocks = useBlocks();
  if (pools.isError || events.isError || blocks.isError) return <><h1>Analytics</h1><p className="note">The network or its explorer did not answer. Figures return when it does.</p></>;
  if (!pools.data || !events.data || !blocks.data) return <><h1>Analytics</h1><p className="note">Loading</p></>;
  // The same figures for everyone: tokens imported on this device are left out.
  const listed = listedPools(pools.data, isCreated) as Pool[];
  const now = Number(blocks.data.timestamp);
  return (
    <div className="stack roomy">
      <section>
        <h1>Analytics</h1>
        <p className="note">Read from the pools on chain, at current pool prices. A trade through two pools counts in both. New and old pools are counted apart, in different tokens, so their figures cannot be added.</p>
      </section>
      <Figures title="New pools" market="new" pools={poolsIn("new", listed)} events={events.data} now={now} />
      <Figures title="tUSD and old pools" market="old" pools={poolsIn("old", listed)} events={events.data} now={now} />
      <Treasury pools={listed} />
    </div>
  );
}

function Figures({ title, market, pools, events, now }: { title: string; market: Market; pools: Pool[]; events: PoolEvent[]; now: number }) {
  const prices = usePrices(market);
  const unit = unitOf[market];
  const open = pools.some((p) => p.supply > 0n);
  if (!unit || !open) return <section><h2 className="part">{title}</h2><p className="note">No pool is open yet, so there are no figures.</p></section>;
  if (prices[contracts.WQMS.toLowerCase()] === undefined) return <section><h2 className="part">{title}</h2><p className="note">There are no totals, because the {unit.symbol} pool that sets prices is empty or too small.</p></section>;
  const shown = events.filter((e) => pools.some((p) => p.address === e.pool.address));
  const t = totals(shown, now, prices, decimalsOf) as { volume: number; volumeDay: number; trades: number; tradesDay: number };
  const liquidity = pools.reduce((sum, p) => sum + worth(p.reserve0, p.token0, prices) + worth(p.reserve1, p.token1, prices), 0);
  const days = dailyVolume(shown, now, 14, prices, decimalsOf) as Day[];
  return (
    <>
      <section>
        <h2 className="part">{title}</h2>
        <p className="note">In {unit.symbol}.</p>
        <dl className="figures">
          <div><dt>Liquidity</dt><dd>{units(liquidity)}</dd></div>
          <div><dt>Volume, last 24 hours</dt><dd>{units(t.volumeDay)}</dd></div>
          <div><dt>Volume, all time</dt><dd>{units(t.volume)}</dd></div>
          <div><dt>Trades, all time</dt><dd>{t.trades}</dd></div>
          <div><dt>Earned by liquidity providers</dt><dd>{units(t.volume * 0.0025)}</dd></div>
          <div><dt>Earned by the treasury</dt><dd>{units(t.volume * 0.0005)}</dd></div>
        </dl>
      </section>
      <VolumeChart days={days} symbol={unit.symbol} />
      <PoolTable pools={pools} events={shown} prices={prices} now={now} />
    </>
  );
}

type Day = { day: number; volume: number; trades: number };
const date = (seconds: number) => new Date(seconds * 1000).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

function VolumeChart({ days, symbol }: { days: Day[]; symbol: string }) {
  const [active, setActive] = useState<number | null>(null);
  const top = Math.max(...days.map((d) => d.volume));
  const shown = active === null ? null : days[active];
  return (
    <section>
      <h3>Volume per day</h3>
      <p className="readout" aria-live="polite">{shown ? `${date(shown.day)}: ${units(shown.volume)} ${symbol} in ${shown.trades} ${shown.trades === 1 ? "trade" : "trades"}` : `Last 14 days in ${symbol}. Touch a bar for its figure.`}</p>
      <p className="trend-key"><b data-trend="up">Green</b>: more than the day before. <b data-trend="down">Red</b>: less.</p>
      <div className="bars" onPointerLeave={() => setActive(null)}>
        {days.map((d, i) => (
          <button key={d.day} data-trend={i > 0 && d.volume < days[i - 1].volume ? "down" : "up"} data-active={active === i || undefined} aria-label={`${date(d.day)}, ${units(d.volume)} ${symbol}`}
            onPointerEnter={() => setActive(i)} onFocus={() => setActive(i)} onClick={() => setActive(i)} onBlur={() => setActive(null)}>
            {d.volume > 0 && d.volume === top && <span>{units(d.volume)}</span>}
            <i style={{ height: top ? `${Math.max(d.volume ? 2 : 0, (d.volume / top) * 100)}%` : 0 }} />
          </button>
        ))}
      </div>
      <p className="axis"><span>{date(days[0].day)}</span><span>{date(days[days.length - 1].day)}</span></p>
    </section>
  );
}

function PoolTable({ pools, events, prices, now }: { pools: Pool[]; events: PoolEvent[]; prices: Record<string, number>; now: number }) {
  const rows = pools.filter((p) => p.supply > 0n).map((p) => {
    const own = events.filter((e) => e.pool.address === p.address);
    const t = totals(own, now, prices, decimalsOf) as { volume: number; volumeDay: number };
    return { p, ...t, liquidity: worth(p.reserve0, p.token0, prices) + worth(p.reserve1, p.token1, prices) };
  }).sort((a, b) => b.volume - a.volume);
  return (
    <section>
      <h3>By pool</h3>
      <div className="scroll">
        <table>
          <thead><tr><th scope="col">Pool</th><th scope="col">Liquidity</th><th scope="col">24 hours</th><th scope="col">All time</th></tr></thead>
          <tbody>
            {rows.map(({ p, liquidity, volume, volumeDay }) => (
              <tr key={p.address}><th scope="row">{tokenAt(p.token0)!.symbol} / {tokenAt(p.token1)!.symbol}</th><td>{units(liquidity)}</td><td>{units(volumeDay)}</td><td>{units(volume)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

const multicallAbi = parseAbi(["struct Call { address target; bool allowFailure; bytes callData; }", "struct Result { bool success; bytes returnData; }", "function aggregate3(Call[] calls) payable returns (Result[])"]);

/** Shown to the treasury and deployer accounts. The contract always pays the treasury, whoever calls it. */
function Treasury({ pools }: { pools: Pool[] }) {
  const { address } = useConnected();
  const tx = useTx();
  if (!address || !multicall3 || !operators.includes(address.toLowerCase())) return null;
  const owed = pools.flatMap((p) => [{ pool: p.address, token: p.token0, value: p.owed0 }, { pool: p.address, token: p.token1, value: p.owed1 }]).filter((o) => o.value > 0n);
  const sums = new Map<string, bigint>();
  for (const o of owed) sums.set(o.token, (sums.get(o.token) ?? 0n) + o.value);
  return (
    <>
      <section className="card">
        <h2>Treasury fees</h2>
        <p>Fees wait in the pools until someone sends them on. They can only go to the treasury address set in the contract.</p>
        {owed.length > 0 && <dl className="preview">{[...sums].map(([token, value]) => <div key={token}><dt>{tokenAt(token)!.native ? "WQMS" : tokenAt(token)!.symbol}</dt><dd>{amount(value, tokenAt(token)!.decimals)}</dd></div>)}</dl>}
        <button className="primary" disabled={!owed.length || tx.state?.busy}
          onClick={() => tx.execute({
            title: "Send fees to the treasury",
            call: {
              to: multicall3!, abi: multicallAbi, functionName: "aggregate3",
              args: [owed.map((o) => ({ target: o.pool, allowFailure: false, callData: encodeFunctionData({ abi: pairAbi, functionName: "collectProtocolFee", args: [o.token] }) }))],
            },
          })}>
          {owed.length ? "Send fees to the treasury" : "No fees waiting"}
        </button>
      </section>
      {tx.state && <TxPanel state={tx.state} onClose={tx.reset} />}
    </>
  );
}
