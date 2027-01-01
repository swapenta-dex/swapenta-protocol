"use client";
import type { IChartApi, ISeriesApi, UTCTimestamp } from "lightweight-charts";
import { useEffect, useRef, useState } from "react";
import launch from "@repo/config/launch.json";
import { priceOf } from "@repo/lib/curve.mjs";
import { useQuery } from "@tanstack/react-query";
import type { Address } from "viem";
import { usePublicClient } from "wagmi";
import { candles, capAtGoal, marketCap, poolPrice, priceAt } from "@repo/lib/curve-history.mjs";
import { pairAbi } from "@/generated/abis";
import { isFirst, useCurveHistory } from "@/lib/activity";
import type { CreatedInfo } from "@/lib/created";
import { amount, short, testDollars, tinyPrice } from "@/lib/format";
import { chain, explorer, native, type Token } from "@/lib/network";

type Candle = { time: number; open: number; high: number; low: number; close: number };
type Unit = "usd" | "qms";
const FRAMES = [["1m", 60], ["5m", 300], ["15m", 900], ["1h", 3_600], ["1D", 86_400]] as const;
const DAY = 86_400;
const USD = Number(launch.testnet.testUsdPerQms);
const Q = native.symbol;
/** The library draws times as UTC, so they are shifted to read as local time. */
const local = (time: number) => (time - new Date(time * 1000).getTimezoneOffset() * 60) as UTCTimestamp;
const write = (qms: number, unit: Unit) => (unit === "usd" ? `$${short(qms * USD)}` : `${short(qms)} ${Q}`);

/** The market cap of a token, first on its curve and then in its pool, from its own trades. Dollars come from a made-up price, and every place that shows them says so. */
export function CurveChart({ token, curve, pool }: { token: Token; curve: NonNullable<CreatedInfo["curve"]>; /** Where it trades after the move. */ pool?: Address }) {
  const history = useCurveHistory(token.address);
  const [unit, setUnit] = useState<Unit>("usd");
  const points = history.data?.points ?? [];
  const failed = !history.data && history.failureCount > 0;
  const last = points.at(-1);
  const inPool = usePoolPrice(token.address, curve.moved ? pool : undefined);
  // The chain is ahead of the explorer, so the price now comes from the curve or the pool itself.
  const now = curve.moved ? (inPool.data ?? last?.price) : priceOf(curve);
  const start = priceOf({ ...curve, reserve: 0n, sold: 0n });
  if (now === undefined) return <section className="card"><h2>Market cap</h2><p>{failed ? "The trades could not be read. The chart will try again shortly." : history.isPending ? "Loading" : "The explorer has not listed the trades yet."}</p></section>;

  const clock = Math.floor(Date.now() / 1000);
  const dayAgo = points.length && points[0].time < clock - DAY ? priceAt(points, clock - DAY) : null;
  const live = last && Math.abs(now / last.price - 1) > 1e-9 ? [...points, { time: Math.max(clock, last.time), price: now }] : points;
  return (
    <section className="card curve-chart">
      <div className="cap-head">
        <div>
          <h2>Market cap</h2>
          <p className="cap num">{write(marketCap(now), unit)} {unit === "usd" && <small>test dollars</small>}</p>
        </div>
        <div className="unit-tabs" role="group" aria-label="Unit">
          <button aria-pressed={unit === "usd"} onClick={() => setUnit("usd")}>Test $</button>
          <button aria-pressed={unit === "qms"} onClick={() => setUnit("qms")}>{Q}</button>
        </div>
      </div>
      <p className="changes num">{dayAgo && <Change from={dayAgo} to={now} label="in 24 hours" />}<Change from={start} to={now} label="since launch" /></p>
      {points.length ? <Canvas points={live} unit={unit} goal={capAtGoal(curve.goal)} moved={curve.moved} symbol={token.symbol} /> : <p className="note">{failed ? "The trades could not be read. The chart will try again shortly." : history.isPending ? "Loading the chart" : "The chart appears a few seconds after the launch."}</p>}
      <p className="small">1 {token.symbol} = {unit === "usd" ? `$${tinyPrice(now * USD)} in test dollars` : `${tinyPrice(now)} ${Q}`}.{curve.moved && " It left its curve, so this price comes from its pool, and large sales can push it below the launch price."} Market cap is that price times all 1,000,000,000 tokens. Dollars use a made-up test price of {testDollars(launch.testnet.testUsdPerQms)} for 1 {Q}, so they are not a real value.</p>
      {points.length > 1 && (
        <details>
          <summary>Latest trades</summary>
          <ul className="rows">
            {points.slice(1).slice(-10).reverse().map((p) => (
              <li key={p.hash + p.price}>
                <span><b data-side={p.side}>{p.side === "buy" ? "▲ Buy" : "▼ Sell"}</b><small>{amount(p.qms, 18)} {Q}{p.inPool && ", in its pool"}</small></span>
                <span className="end"><span className="num">{write(marketCap(p.price), unit)}</span><a href={explorer("tx", p.hash)} target="_blank" rel="noreferrer">{new Date(p.time * 1000).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</a></span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function Change({ from, to, label }: { from: number; to: number; label: string }) {
  const percent = (to / from - 1) * 100;
  const side = Math.abs(percent) < 0.005 ? undefined : percent > 0 ? "buy" : "sell";
  return <span><b data-side={side}>{side === "buy" ? "▲ +" : side === "sell" ? "▼ −" : ""}{Math.abs(percent).toLocaleString("en-US", { maximumFractionDigits: 2 })}%</b> {label}</span>;
}

/** The price in the pool right now, read from the chain. */
function usePoolPrice(token: Address, pool: Address | undefined) {
  const client = usePublicClient();
  return useQuery({
    queryKey: ["pool-price", chain.id, pool], enabled: Boolean(pool), refetchInterval: 8_000,
    queryFn: async () => poolPrice(await client!.readContract({ address: pool!, abi: pairAbi, functionName: "getReserves" }), isFirst(token)),
  });
}

function Canvas({ points, unit, goal, moved, symbol }: { points: { time: number; price: number }[]; unit: Unit; goal: number; moved: boolean; symbol: string }) {
  const [frame, setFrame] = useState<number>(300);
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi>(null);
  const framed = useRef(0);
  const [series, setSeries] = useState<ISeriesApi<"Candlestick"> | null>(null);
  const [shown, setShown] = useState<Candle | null>(null);

  useEffect(() => {
    let gone = false;
    void import("lightweight-charts").then(({ createChart, CandlestickSeries, ColorType, CrosshairMode }) => {
      if (gone) return;
      const css = getComputedStyle(box.current!);
      const color = (name: string) => css.getPropertyValue(name).trim();
      const made = createChart(box.current!, {
        autoSize: true,
        layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: color("--muted"), fontFamily: css.fontFamily, fontSize: 12 },
        grid: { vertLines: { color: color("--grid") }, horzLines: { color: color("--grid") } },
        rightPriceScale: { borderColor: color("--line"), scaleMargins: { top: 0.12, bottom: 0.08 } },
        timeScale: { borderColor: color("--line"), timeVisible: true, rightOffset: 3 },
        crosshair: { mode: CrosshairMode.Normal },
        handleScroll: { vertTouchDrag: false }, // a vertical swipe scrolls the page
      });
      const bars = made.addSeries(CandlestickSeries, { upColor: color("--up"), wickUpColor: color("--up"), downColor: color("--down"), wickDownColor: color("--down"), borderVisible: false });
      made.subscribeCrosshairMove((e) => setShown((e.seriesData.get(bars) as unknown as Candle) ?? null));
      chart.current = made;
      setSeries(bars);
    });
    return () => {
      gone = true;
      chart.current?.remove();
      chart.current = null;
    };
  }, []);

  const scale = unit === "usd" ? USD : 1;
  const list = (candles(points, frame) as Candle[]).map((c) => ({ time: local(c.time), open: marketCap(c.open) * scale, high: marketCap(c.high) * scale, low: marketCap(c.low) * scale, close: marketCap(c.close) * scale }));
  const key = JSON.stringify(list);
  useEffect(() => {
    if (!series) return;
    series.applyOptions({ priceFormat: { type: "custom", minMove: 0.01, formatter: (v: number) => write(v / scale, unit) } });
    series.setData(JSON.parse(key));
    if (framed.current === frame) return; // new trades must not move what someone is looking at
    framed.current = frame;
    const count = (JSON.parse(key) as unknown[]).length;
    chart.current?.timeScale().setVisibleLogicalRange({ from: count - (count < 24 ? 24 : 40), to: count + 2 });
  }, [series, key, frame, scale, unit]);

  useEffect(() => {
    if (!series) return;
    const line = series.createPriceLine({ price: goal * scale, color: getComputedStyle(box.current!).getPropertyValue("--violet").trim(), lineWidth: 1, lineStyle: 2, axisLabelVisible: true });
    return () => { if (chart.current) series.removePriceLine(line); };
  }, [series, goal, scale]);

  const v = (n: number) => write(n / scale, unit);
  return (
    <div>
      <div className="frames" role="group" aria-label="Time for each candle">{FRAMES.map(([label, seconds]) => <button key={label} aria-pressed={frame === seconds} onClick={() => setFrame(seconds)}>{label}</button>)}</div>
      <p className="ohlc num">{shown ? <>Open <b>{v(shown.open)}</b> High <b>{v(shown.high)}</b> Low <b>{v(shown.low)}</b> Close <b>{v(shown.close)}</b></> : <span className="goal">{moved ? "Moved" : "Moves"} to its pool at {write(goal, unit)}</span>}</p>
      <div ref={box} className="canvas" role="img" aria-label={`Market cap of ${symbol} over time. The latest trades are listed below.`} />
    </div>
  );
}
