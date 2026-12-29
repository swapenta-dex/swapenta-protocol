"use client";
import { useMemo, useState } from "react";
import { equity } from "@repo/lib/perps.mjs";
import { priceText, rateText, signed, useAccount, useNow, usd, venue } from "@/lib/perps";
import type { Account, Market } from "@/lib/perps/venue";
import { Modal } from "../Modal";
import { Chart } from "./Chart";
import { Activity } from "./Positions";
import { Ticket } from "./Ticket";

export function PerpsDesk() {
  if (!venue) return <><h1>Perps</h1><p className="note">Perpetual trading is not available on this network.</p></>;
  return <Desk />;
}

function Desk() {
  const { rules, quote } = venue!;
  const [id, setId] = useState(rules.markets[0].id);
  const market = rules.markets.find((m) => m.id === id)!;
  const account = useAccount();
  const now = useNow();
  const current = quote(id);
  const own = useMemo(() => account?.positions.filter((p) => p.market === id) ?? [], [account?.positions, id]);

  return (
    <div className="perps">
      <header className="p-title"><h1>Perps <span>Demo</span></h1><p>Practice with pretend money. Nothing is sent to your wallet or the network. Price data by <a href={rules.prices.link} target="_blank" rel="noreferrer">{rules.prices.name}</a>, in US dollars.</p></header>
      <div className="p-markets" role="group" aria-label="Market">
        {rules.markets.map((m) => <button key={m.id} aria-pressed={m.id === id} onClick={() => setId(m.id)}>{m.id}/{rules.quote}</button>)}
      </div>
      <Stats market={market} now={now} />
      <Chart market={market} positions={own} now={now} />
      <aside>
        {account && now && current ? <><Ticket market={market} account={account} price={current.price} now={now} /><Summary account={account} /></> : <div className="card p-ticket"><p role="status">{now ? venue!.paused() : "Loading prices"}</p></div>}
      </aside>
      {account && now && current ? <Activity account={account} now={now} onMarket={setId} /> : <section className="p-activity" />}
    </div>
  );
}

function Stats({ market, now }: { market: Market; now: number }) {
  const { quote, funding, paused } = venue!;
  const q = quote(market.id);
  if (!now || !q) return <dl className="p-stats" />;
  const rate = funding(market.id, now);
  const show = (v: bigint) => priceText(v, market.digits);
  const age = Math.max(0, now - q.time);
  return (
    <dl className="p-stats">
      <div className="p-mark"><dt>Mark price</dt><dd>{show(q.price)}<small data-late={Boolean(paused()) || undefined}>Updated {age < 60 ? `${age} s` : `${Math.floor(age / 60)} min`} ago</small></dd></div>
      <div className="p-change"><dt className="p-hidden">Last 24 hours</dt><dd data-tone={q.change >= 0 ? "gain" : "loss"}>{q.change >= 0 ? "+" : ""}{q.change.toFixed(2)}%</dd></div>
      <div><dt>24h high</dt><dd>{show(q.high)}</dd></div>
      <div><dt>24h low</dt><dd>{show(q.low)}</dd></div>
      <div><dt>Demo funding, 1h</dt><dd>{rateText(rate)}<small>{rate >= 0 ? "Longs pay shorts" : "Shorts pay longs"}</small></dd></div>
    </dl>
  );
}

function Summary({ account }: { account: Account }) {
  const { rules, quote, reset } = venue!;
  const [asking, setAsking] = useState(false);
  const margin = account.positions.reduce((s, p) => s + p.margin, 0n) + account.orders.reduce((s, o) => s + o.reserved, 0n);
  const pnl = account.positions.reduce((s, p) => s + (equity(p, quote(p.market)!.price, rules) as bigint) - p.margin, 0n);
  return (
    <section className="card">
      <header><h2>Demo account</h2>{reset && <button className="quiet" onClick={() => setAsking(true)}>Start over</button>}</header>
      <dl className="preview">
        <div><dt>Account value</dt><dd>{usd(account.balance + margin + pnl)}</dd></div>
        <div><dt>Available balance</dt><dd>{usd(account.balance)}</dd></div>
        <div><dt>Margin in use</dt><dd>{usd(margin)}</dd></div>
        <div><dt>Open profit and loss</dt><dd data-tone={pnl > 0n ? "gain" : pnl < 0n ? "loss" : undefined}>{signed(pnl)}</dd></div>
      </dl>
      {asking && (
        <Modal title="Start over?" onClose={() => setAsking(false)}>
          <p>This clears your demo positions and trade history and sets the balance back to {Number(rules.startBalance).toLocaleString("en-US")} demo {rules.quote}.</p>
          <button className="primary" onClick={() => (reset!(), setAsking(false))}>Start over</button>
        </Modal>
      )}
    </section>
  );
}
