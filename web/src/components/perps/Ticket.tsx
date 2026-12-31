"use client";
import { useState, type CSSProperties } from "react";
import { COIN, largestOrder, liquidationPrice, openCost, orderProblem, profit, worstPrice } from "@repo/lib/perps.mjs";
import { parseAmount, percent, plainDigits } from "@/lib/format";
import { plain, priceText, signed, sizeText, usd, venue } from "@/lib/perps";
import type { Account, Market, Side } from "@/lib/perps/venue";
import { useSlippage } from "@/lib/settings";
import { SlippageButton } from "../Slippage";
import { pendingText, verbs } from "./words";

export function Ticket({ market, account, price, now }: { market: Market; account: Account; price: bigint; now: number }) {
  const { rules } = venue!;
  const [side, setSide] = useState<Side>("long");
  const [text, setText] = useState("");
  const [wanted, setLeverage] = useState(5);
  const [triggers, setTriggers] = useState(false);
  const [tp, setTp] = useState("");
  const [sl, setSl] = useState("");
  const [slippage] = useSlippage();

  const leverage = Math.min(wanted, market.maxLeverage);
  const top = market.maxLeverage;
  const at = (x: number) => (x - 1) / (top - 1);
  const ticks = [1, ...[0.25, 0.5, 0.75, 1].map((part) => Math.round(top * part))];
  const value = parseAmount(text, 6);
  const takeProfit = triggers && tp ? parseAmount(tp, 6) : null;
  const stopLoss = triggers && sl ? parseAmount(sl, 6) : null;
  const unreadable = triggers && ((tp && !takeProfit) || (sl && !stopLoss)) ? "Check the take profit and stop loss prices" : null;
  const order = { kind: "open" as const, market: market.id, side, value: value ?? 0n, leverage, takeProfit, stopLoss, limit: worstPrice(price, side, slippage) as bigint };
  const problem = venue!.paused() ?? (orderProblem(order, account, price, market, rules) as string | null) ?? unreadable;

  const cost = value ? openCost(value, leverage, rules) : null;
  const draft = value ? { side, size: (value * COIN) / price, entry: price, margin: cost!.margin, funding: 0n } : null;
  const liquidation = draft && (liquidationPrice(draft, market, rules) as bigint | null);
  const outcome = (at: bigint | null) => (draft && at ? `${signed(profit(draft, at) as bigint)} ${rules.quote} before fees` : "");
  const show = (p: bigint) => priceText(p, market.digits);
  const waiting = account.orders.filter((o) => o.market === market.id).at(-1);
  const latest = account.history.find((f) => f.market === market.id && now - f.time < 30);
  const word = side === "long" ? "Long" : "Short";

  return (
    <section className="card p-ticket" data-side={side}>
      <h2 className="p-hidden">New order</h2>
      <div className="p-sides" role="group" aria-label="Direction">
        <button data-side="long" aria-pressed={side === "long"} onClick={() => setSide("long")}>Long</button>
        <button data-side="short" aria-pressed={side === "short"} onClick={() => setSide("short")}>Short</button>
      </div>
      <p className="p-available"><span>Available</span><b className="num">{usd(account.balance)} demo {rules.quote}</b></p>

      <div className="p-leverage">
        <label htmlFor="p-leverage">Leverage</label><output className="num">{leverage}x</output>
        <input id="p-leverage" type="range" min={1} max={market.maxLeverage} step={1} value={leverage} style={{ "--fill": `${at(leverage) * 100}%` } as CSSProperties} onChange={(e) => setLeverage(Number(e.target.value))} />
        <div className="p-ticks">{ticks.map((t) => <button key={t} style={{ left: `calc(13px + ${at(t)} * (100% - 26px))` }} aria-label={`Set leverage to ${t}x`} aria-pressed={t === leverage} onClick={() => setLeverage(t)}>{t}x</button>)}</div>
      </div>

      <div className="p-size">
        <label htmlFor="p-size">Position size</label>
        <span><input id="p-size" className="num" inputMode="decimal" autoComplete="off" placeholder="0" value={text} onChange={(e) => setText(plainDigits(e.target.value))} />{rules.quote}</span>
        <small>{draft ? `${sizeText(draft.size)} ${market.id}` : `Smallest ${rules.minOrder} ${rules.quote}`}</small>
      </div>
      <div className="p-parts" role="group" aria-label="Share of available balance">
        {[25, 50, 75, 100].map((share) => (
          <button key={share} onClick={() => setText(plain((largestOrder((account.balance * BigInt(share)) / 100n, leverage, rules) as bigint) / 10_000n * 10_000n, 2))}>{share === 100 ? "Max" : `${share}%`}</button>
        ))}
      </div>

      <label className="p-check"><input type="checkbox" checked={triggers} onChange={(e) => setTriggers(e.target.checked)} /> Take profit and stop loss</label>
      {triggers && (
        <div className="p-triggers">
          <PriceInput label="Take profit price" value={tp} onChange={setTp} placeholder={plain((price * (side === "long" ? 105n : 95n)) / 100n, market.digits)} note={outcome(takeProfit)} />
          <PriceInput label="Stop loss price" value={sl} onChange={setSl} placeholder={plain((price * (side === "long" ? 97n : 103n)) / 100n, market.digits)} note={outcome(stopLoss)} />
        </div>
      )}

      <dl className="preview">
        <div><dt>Entry price, about</dt><dd>{show(price)}</dd></div>
        <div data-level={draft ? "bad" : undefined}><dt>Liquidation price, about</dt><dd>{!draft ? "Enter a size" : liquidation ? show(liquidation) : "None"}</dd></div>
        <div><dt>Margin</dt><dd>{cost ? `${usd(cost.margin)} ${rules.quote}` : "0"}</dd></div>
        <div><dt>Opening fee, {percent(rules.feeBps)}</dt><dd>{cost ? `${usd(-cost.fee).slice(1)} ${rules.quote}` : "0"}</dd></div>
        <div><dt>Worst price accepted</dt><dd>{show(order.limit)}</dd></div>
      </dl>
      <SlippageButton />
      <button className="primary p-submit" data-side={side} disabled={Boolean(problem)} onClick={async () => { await venue!.submit(order); setText(""); setTp(""); setSl(""); }}>
        {problem ?? `${word} ${market.id} ${leverage}x`}
      </button>
      <p className="p-status" role="status">{waiting ? pendingText(waiting, now) : latest ? `${verbs[latest.action](latest)}${latest.action === "cancelled" ? "" : ` at ${show(latest.price)}`}.` : ""}</p>
    </section>
  );
}

export function PriceInput({ label, value, onChange, placeholder, note }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; note?: string }) {
  return (
    <label className="p-price"><span>{label}</span>
      <input className="text num" inputMode="decimal" autoComplete="off" value={value} placeholder={placeholder} onChange={(e) => onChange(plainDigits(e.target.value))} />
      {note && <small>{note}</small>}
    </label>
  );
}
