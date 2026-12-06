"use client";

import { useEffect, useRef } from "react";
import {
  CandlestickSeries,
  ColorType,
  createChart,
  createSeriesMarkers,
  LineSeries,
  type UTCTimestamp,
} from "lightweight-charts";
import type { Candle, Trade } from "@/lib/strategy/types";

export function PriceChart({
  candles,
  trades,
  equity,
  startTime,
}: {
  candles: Candle[];
  trades: Trade[];
  equity: { t: number; v: number }[];
  startTime?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    const chart = createChart(ref.current, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: "#71717a", panes: { separatorColor: "#27272a" } },
      grid: { vertLines: { color: "#16181c" }, horzLines: { color: "#16181c" } },
      timeScale: { timeVisible: true, secondsVisible: false },
      rightPriceScale: { borderVisible: false },
    });
    const price = chart.addSeries(CandlestickSeries, {
      upColor: "#10b981",
      downColor: "#f43f5e",
      wickUpColor: "#10b981",
      wickDownColor: "#f43f5e",
      borderVisible: false,
      priceFormat: { type: "price", precision: 8, minMove: 0.00000001 },
    });
    price.setData(candles.map(([t, o, h, l, c]) => ({ time: t as UTCTimestamp, open: o, high: h, low: l, close: c })));

    const markers = trades.map((tr) => ({
      time: tr.t as UTCTimestamp,
      position: tr.side === "buy" ? ("belowBar" as const) : ("aboveBar" as const),
      shape: tr.side === "buy" ? ("arrowUp" as const) : ("arrowDown" as const),
      color: tr.side === "buy" ? "#10b981" : "#f43f5e",
      text: tr.side === "buy" ? "B" : "S",
    }));
    if (startTime) {
      const first = candles.find((c) => c[0] >= startTime);
      if (first) markers.push({ time: first[0] as UTCTimestamp, position: "aboveBar", shape: "arrowDown", color: "#60a5fa", text: "start" });
    }
    markers.sort((a, b) => a.time - b.time);
    createSeriesMarkers(price, markers);

    const eq = chart.addSeries(LineSeries, { color: "#e4e4e7", lineWidth: 2, priceFormat: { type: "price", precision: 2, minMove: 0.01 } }, 1);
    eq.setData(equity.map((e) => ({ time: e.t as UTCTimestamp, value: e.v })));
    chart.panes()[1]?.setHeight(110);
    chart.timeScale().fitContent();
    return () => chart.remove();
  }, [candles, trades, equity, startTime]);

  return <div ref={ref} className="h-[440px] w-full" />;
}
