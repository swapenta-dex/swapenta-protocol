"use client";
import type { IChartApi, IPriceLine, ISeriesApi, UTCTimestamp } from "lightweight-charts";
import { useEffect, useRef, useState } from "react";
import { liquidationPrice } from "@repo/lib/perps.mjs";
import { venue } from "@/lib/perps";
import type { Candle, Market, Position } from "@/lib/perps/venue";

/** The library draws times as UTC, so they are shifted to read as local time. */
const local = (time: number) => (time - new Date(time * 1000).getTimezoneOffset() * 60) as UTCTimestamp;
const bar = (c: Candle) => ({ ...c, time: local(c.time) });

export function Chart({ market, positions, now }: { market: Market; positions: Position[]; now: number }) {
  const [frame, setFrame] = useState<number>(venue!.frames[0][1]);
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi>(null);
  const lines = useRef<IPriceLine[]>([]);
  const [series, setSeries] = useState<ISeriesApi<"Candlestick"> | null>(null);
  const [shown, setShown] = useState<Candle | null>(null);
  const loaded = useRef<{ key: string; list: Candle[] }>({ key: "", list: [] });
  const [failed, setFailed] = useState(false);
  const key = `${market.id}:${frame}`;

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
        rightPriceScale: { borderColor: color("--line") },
        timeScale: { borderColor: color("--line"), timeVisible: true, rightOffset: 4 },
        crosshair: { mode: CrosshairMode.Normal },
        handleScroll: { vertTouchDrag: false }, // a vertical swipe scrolls the page
      });
      const candles = made.addSeries(CandlestickSeries, { upColor: color("--long"), wickUpColor: color("--long"), downColor: color("--short"), wickDownColor: color("--short"), borderVisible: false });
      made.subscribeCrosshairMove((e) => setShown((e.seriesData.get(candles) as unknown as Candle) ?? null));
      chart.current = made;
      setSeries(candles);
    });
    return () => {
      gone = true;
      chart.current?.remove();
      chart.current = null;
    };
  }, []);

  useEffect(() => {
    if (!series || !now) return;
    let stale = false;
    venue!.candles(market.id, frame).then((list) => {
      if (stale || !list.length) return;
      setFailed(false);
      const { key: shownKey, list: shownList } = loaded.current;
      if (shownKey === key && shownList === list) return;
      loaded.current = { key, list };
      series.applyOptions({ priceFormat: { type: "price", precision: market.digits, minMove: 10 ** -market.digits } });
      series.setData(list.map(bar));
      if (shownKey === key) return;
      series.priceScale().applyOptions({ autoScale: true });
      chart.current?.timeScale().setVisibleLogicalRange({ from: Math.max(-1, list.length - 60), to: list.length + 3 });
    }, () => {
      if (stale || loaded.current.key === key) return;
      series.setData([]); // never leave another market's candles on screen
      setFailed(true);
    });
    return () => { stale = true; };
  }, [series, key, frame, market, now]);

  useEffect(() => {
    if (!series) return;
    lines.current.forEach((l) => series.removePriceLine(l));
    const css = getComputedStyle(box.current!);
    lines.current = positions.flatMap((p) => {
      const word = p.side === "long" ? "Long" : "Short";
      const line = (price: bigint | null, title: string, name: string, lineStyle: 0 | 2) =>
        price ? [series.createPriceLine({ price: Number(price) / 1e6, title, color: css.getPropertyValue(name).trim(), lineWidth: 1, lineStyle, axisLabelVisible: true })] : [];
      return [
        ...line(p.entry, `${word} entry`, p.side === "long" ? "--long" : "--short", 0),
        ...line(liquidationPrice(p, market, venue!.rules) as bigint | null, "Liquidation", "--bad", 2),
        ...line(p.takeProfit, "Take profit", "--gain", 2),
        ...line(p.stopLoss, "Stop loss", "--warn", 2),
      ];
    });
  }, [series, positions, market]);

  const digits = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: market.digits, maximumFractionDigits: market.digits });
  return (
    <section className="p-chart" aria-label={`${market.id} price chart`}>
      <div className="p-frames">
        {venue!.frames.map(([label, seconds]) => <button key={label} aria-pressed={frame === seconds} onClick={() => setFrame(seconds)}>{label}</button>)}
      </div>
      <p className="p-ohlc num">{shown ? <>O <b>{digits(shown.open)}</b> H <b>{digits(shown.high)}</b> L <b>{digits(shown.low)}</b> C <b>{digits(shown.close)}</b></> : failed ? "The price source is busy. The chart will try again shortly." : "US dollars"}</p>
      <div ref={box} className="p-canvas" />
    </section>
  );
}
