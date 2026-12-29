"use client";
import { useState } from "react";
import { equity, fundingOwed, liquidationPrice, notional, triggerProblem, worstPrice } from "@repo/lib/perps.mjs";
import { parseAmount } from "@/lib/format";
import { plain, priceText, signed, sizeText, usd, venue } from "@/lib/perps";
import type { Account, Fill, Market, Position } from "@/lib/perps/venue";
import { useSlippage } from "@/lib/settings";
import { Modal } from "../Modal";
import { PriceInput } from "./Ticket";
import { pendingText, verbs, word } from "./words";

const tone = (v: bigint) => (v > 0n ? "gain" : v < 0n ? "loss" : undefined);
const quote = () => venue!.rules.quote;
const marketOf = (id: string) => venue!.rules.markets.find((m) => m.id === id)!;

export function Activity({ account, now, onMarket }: { account: Account; now: number; onMarket: (id: string) => void }) {
  const [tab, setTab] = useState<"open" | "history">("open");
  const count = account.positions.length + account.orders.length;
  return (
    <section className="p-activity">
      <div className="p-tabs">
        <button aria-pressed={tab === "open"} onClick={() => setTab("open")}>Open positions{count ? ` (${count})` : ""}</button>
        <button aria-pressed={tab === "history"} onClick={() => setTab("history")}>Trade history</button>
      </div>
      {tab === "history" ? <History fills={account.history} /> : (
        <>
          {account.orders.map((o) => (
            <p key={o.id} className="p-pending" role="status">{pendingText(o, now)}</p>
          ))}
          {!count && <p className="note">No open positions. Pick a side and a size to open one.</p>}
          <ul className="p-list">{account.positions.map((p) => <Row key={p.id} p={p} busy={account.orders.some((o) => o.kind === "close" && o.market === p.market && o.side === p.side)} onMarket={onMarket} />)}</ul>
        </>
      )}
    </section>
  );
}

function Row({ p, busy, onMarket }: { p: Position; busy: boolean; onMarket: (id: string) => void }) {
  const [open, setOpen] = useState<"close" | "triggers" | null>(null);
  const { rules } = venue!;
  const market = marketOf(p.market);
  const mark = venue!.quote(p.market)!.price;
  const pnl = (equity(p, mark, rules) as bigint) - p.margin;
  const owed = fundingOwed(p, rules) as bigint;
  const value = notional(p.size, mark) as bigint;
  const liquidation = liquidationPrice(p, market, rules) as bigint | null;
  const show = (v: bigint | null) => (v ? priceText(v, market.digits) : "None");
  return (
    <li>
      <header>
        <button className="p-name" onClick={() => onMarket(p.market)}>{p.market}/{quote()}</button>
        <span className="p-tag" data-side={p.side}>{word(p.side)} {(Number(notional(p.size, p.entry)) / Number(p.margin)).toFixed(1)}x</span>
        <span className="p-pnl num" data-tone={tone(pnl)}>{signed(pnl)} {quote()} <small>{((Number(pnl) / Number(p.margin)) * 100).toFixed(1).replace(/^-0\.0$/, "0.0")}%</small></span>
      </header>
      <dl>
        <div><dt>Size</dt><dd>{sizeText(p.size)} {p.market}</dd></div>
        <div><dt>Value</dt><dd>{usd(value)}</dd></div>
        <div><dt>Entry price</dt><dd>{show(p.entry)}</dd></div>
        <div><dt>Mark price</dt><dd>{show(mark)}</dd></div>
        <div data-level="bad"><dt>Liquidation price</dt><dd>{show(liquidation)}</dd></div>
        <div><dt>Margin</dt><dd>{usd(p.margin)}</dd></div>
        <div><dt>Take profit</dt><dd>{show(p.takeProfit)}</dd></div>
        <div><dt>Stop loss</dt><dd>{show(p.stopLoss)}</dd></div>
        <div><dt>{owed < 0n ? "Funding received" : "Funding paid"}</dt><dd>{usd(owed < 0n ? -owed : owed)}</dd></div>
      </dl>
      <p className="p-actions"><button className="button" onClick={() => setOpen("triggers")}>Take profit / Stop loss</button><button className="button" disabled={busy} onClick={() => setOpen("close")}>{busy ? "Closing" : "Close position"}</button></p>
      {open === "close" && <Close p={p} market={market} mark={mark} pnl={pnl} onDone={() => setOpen(null)} />}
      {open === "triggers" && <Triggers p={p} market={market} mark={mark} onDone={() => setOpen(null)} />}
    </li>
  );
}

function Close({ p, market, mark, pnl, onDone }: { p: Position; market: Market; mark: bigint; pnl: bigint; onDone: () => void }) {
  const [share, setShare] = useState(100);
  const [slippage] = useSlippage();
  const part = (v: bigint) => (v * BigInt(share)) / 100n;
  const { rules } = venue!;
  const fee = ((notional(part(p.size), mark) as bigint) * BigInt(rules.feeBps)) / 10_000n;
  return (
    <Modal title={`Close ${word(p.side).toLowerCase()} ${p.market}`} onClose={onDone}>
      <div className="choices">{[25, 50, 75, 100].map((s) => <button key={s} aria-pressed={share === s} onClick={() => setShare(s)}>{s}%</button>)}</div>
      <dl className="preview">
        <div><dt>Closing</dt><dd>{sizeText(part(p.size))} {p.market}</dd></div>
        <div><dt>Mark price</dt><dd>{priceText(mark, market.digits)}</dd></div>
        <div><dt>Result after fee, about</dt><dd data-tone={tone(part(pnl) - fee)}>{signed(part(pnl) - fee)} {rules.quote}</dd></div>
      </dl>
      <p>It fills at the next block's price. If that is more than your slippage limit away, the close is cancelled and the position stays open.</p>
      <button className="primary" disabled={Boolean(venue!.paused())} onClick={async () => { await venue!.submit({ kind: "close", market: p.market, side: p.side, part: share * 100, limit: worstPrice(mark, p.side, slippage, false) as bigint }); onDone(); }}>{venue!.paused() ?? `Close ${share}%`}</button>
    </Modal>
  );
}

function Triggers({ p, market, mark, onDone }: { p: Position; market: Market; mark: bigint; onDone: () => void }) {
  const [tp, setTp] = useState(p.takeProfit ? plain(p.takeProfit, market.digits) : "");
  const [sl, setSl] = useState(p.stopLoss ? plain(p.stopLoss, market.digits) : "");
  const next = { takeProfit: tp ? parseAmount(tp, 6) : null, stopLoss: sl ? parseAmount(sl, 6) : null };
  const problem = (tp && !next.takeProfit) || (sl && !next.stopLoss) ? "Enter a price" : venue!.paused() ?? (triggerProblem(next, p, mark, market, venue!.rules) as string | null);
  return (
    <Modal title="Take profit and stop loss" onClose={onDone}>
      <p>The position closes at the first price update that reaches one of these. Prices update about once a minute, so the fill can be past it. Leave a box empty for none. Mark price now: {priceText(mark, market.digits)}.</p>
      <PriceInput label="Take profit price" value={tp} onChange={setTp} />
      <PriceInput label="Stop loss price" value={sl} onChange={setSl} />
      <p className="error" role="alert">{problem}</p>
      <button className="primary" disabled={Boolean(problem)} onClick={async () => { await venue!.setTriggers(p.id, next); onDone(); }}>Save</button>
    </Modal>
  );
}

function History({ fills }: { fills: Fill[] }) {
  if (!fills.length) return <p className="note">No trades yet.</p>;
  return (
    <ul className="rows p-history">
      {fills.map((f) => (
        <li key={f.id}>
          <span><b>{verbs[f.action](f)}</b><small>{priceText(f.price, marketOf(f.market).digits)} {quote()}, {new Date(f.time * 1000).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}</small></span>
          <span className="end"><b className="num" data-tone={tone(f.result)}>{signed(f.result)}</b><small>{f.action === "opened" ? "Fee" : f.action === "cancelled" ? "Refunded" : "Result"}</small></span>
        </li>
      ))}
    </ul>
  );
}
