import type { BacktestResult } from "@/lib/strategy/types";

const pct = (n: number | null) => (n === null ? "—" : `${n > 0 ? "+" : ""}${n.toFixed(1)}%`);
const tone = (n: number) => (n > 0 ? "text-emerald-400" : n < 0 ? "text-rose-400" : "");

export function Stats({ r }: { r: BacktestResult }) {
  const items: [string, string, string][] = [
    ["Strategy", pct(r.returnPct), tone(r.returnPct)],
    ["Buy & hold", pct(r.holdPct), tone(r.holdPct)],
    ["Max drawdown", `-${r.maxDrawdownPct.toFixed(1)}%`, ""],
    ["Closed trades", String(r.closedTrades), ""],
    ["Win rate", r.winRatePct === null ? "—" : `${r.winRatePct.toFixed(0)}%`, ""],
    ["Time in market", `${r.exposurePct.toFixed(0)}%`, ""],
  ];
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
      {items.map(([k, v, c]) => (
        <div key={k} className="rounded-lg bg-white/5 p-3">
          <div className="text-xs opacity-60">{k}</div>
          <div className={`font-mono text-lg ${c}`}>{v}</div>
        </div>
      ))}
    </div>
  );
}

export function fmtUsd(n: number) {
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}K`;
  return `$${n.toFixed(2)}`;
}

export function fmtPrice(n: number) {
  if (n === 0) return "$0";
  if (n >= 1) return `$${n.toFixed(4)}`;
  return `$${n.toPrecision(4)}`;
}
