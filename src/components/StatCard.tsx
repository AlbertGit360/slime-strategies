// Performance metrics of a backtest or a run, in a compact terminal-style grid.
import type { BacktestResult } from "@/lib/strategy/types";
import { scoreOf } from "@/lib/strategy/score";

export const signed = (n: number, d = 1) => `${n > 0 ? "+" : ""}${n.toFixed(d)}%`;
export const tone = (n: number) => (n > 0 ? "text-emerald-400" : n < 0 ? "text-rose-400" : "");
export const fmtApr = (n: number | null) =>
  n === null ? "—" : Math.abs(n) >= 10000 ? `${n > 0 ? "+" : ""}${(n / 1000).toFixed(0)}K%` : signed(n, 0);

function Tile({ label, value, sub, className = "" }: { label: string; value: string; sub?: string; className?: string }) {
  return (
    <div className="bg-[#0d0f12] px-4 py-3">
      <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">{label}</div>
      <div className={`mt-1 font-mono text-xl tabular-nums ${className}`}>{value}</div>
      {sub && <div className="mt-0.5 font-mono text-xs text-zinc-500">{sub}</div>}
    </div>
  );
}

export function StatCard({ r, label }: { r: BacktestResult; label: string }) {
  const s = scoreOf(r);
  const period = s.days >= 1 ? `${s.days.toFixed(0)} days` : `${r.bars} candles`;
  return (
    <div className="panel overflow-hidden p-0">
      <div className="flex items-center justify-between border-b border-zinc-800 px-4 py-2.5">
        <div className="text-sm font-medium text-zinc-200">Performance</div>
        <div className="text-xs text-zinc-500">
          {label} · {period} · $1,000 paper capital
        </div>
      </div>
      <div className="grid grid-cols-2 gap-px bg-zinc-800 sm:grid-cols-4">
        <Tile label="Total return" value={signed(r.returnPct)} className={tone(r.returnPct)} sub={`$${r.endEquity.toFixed(2)} equity`} />
        <Tile label="APR (simple)" value={fmtApr(s.aprPct)} className={tone(s.aprPct ?? 0)} />
        <Tile label="Win rate" value={r.winRatePct === null ? "—" : `${r.winRatePct.toFixed(0)}%`} sub={`${s.wins} won · ${s.losses} lost`} />
        <Tile label="Max drawdown" value={`-${r.maxDrawdownPct.toFixed(1)}%`} className={r.maxDrawdownPct > 0 ? "text-rose-400" : ""} />
        <Tile label="vs buy & hold" value={signed(s.vsHoldPct)} className={tone(s.vsHoldPct)} sub={`hold ${signed(r.holdPct)}`} />
        <Tile label="Closed trades" value={String(r.closedTrades)} />
        <Tile label="Time in market" value={`${r.exposurePct.toFixed(0)}%`} />
        <Tile label="Period" value={period} sub={`${new Date(r.from * 1000).toLocaleDateString("en-GB")} – ${new Date(r.to * 1000).toLocaleDateString("en-GB")}`} />
      </div>
    </div>
  );
}
