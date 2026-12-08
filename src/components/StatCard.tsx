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

/** Caveats that the headline numbers hide: open losers, no stop-loss, profit from a few trades. */
export function honestyNotes(r: BacktestResult): { text: string; warn: boolean }[] {
  const notes: { text: string; warn: boolean }[] = [];
  if (!r.lossExit && r.closedTrades > 0)
    notes.push({
      text: "No stop-loss: these rules never sell at a loss, so the win rate counts winners only. Losing positions stay open and show up in the drawdown.",
      warn: true,
    });
  if (r.openCostUsd > 0) {
    const pct = (r.openPnlUsd / r.openCostUsd) * 100;
    notes.push({
      text: `Position still open at the end: $${r.openCostUsd.toFixed(0)} invested, ${r.openPnlUsd >= 0 ? "+" : "-"}$${Math.abs(r.openPnlUsd).toFixed(0)} (${signed(pct)}) not realised yet.`,
      warn: r.openPnlUsd < 0,
    });
  }
  if (r.top3Share !== null && r.top3Share >= 0.5)
    notes.push({
      text: `${(r.top3Share * 100).toFixed(0)}% of the realised profit came from the 3 best trades: the result leans on a few big moves.`,
      warn: true,
    });
  return notes;
}

export function StatCard({ r, label }: { r: BacktestResult; label: string }) {
  const s = scoreOf(r);
  const notes = honestyNotes(r);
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
        <Tile
          label="Total return"
          value={signed(r.returnPct)}
          className={tone(r.returnPct)}
          sub={`$${r.endEquity.toFixed(2)} equity`}
        />
        <Tile label="APR (simple)" value={fmtApr(s.aprPct)} className={tone(s.aprPct ?? 0)} />
        <Tile
          label="Win rate"
          value={r.winRatePct === null ? "—" : `${r.winRatePct.toFixed(0)}%`}
          sub={`${s.wins} won · ${s.losses} lost`}
        />
        <Tile
          label="Max drawdown"
          value={`-${r.maxDrawdownPct.toFixed(1)}%`}
          className={r.maxDrawdownPct > 0 ? "text-rose-400" : ""}
        />
        <Tile
          label="vs buy & hold"
          value={signed(s.vsHoldPct)}
          className={tone(s.vsHoldPct)}
          sub={`hold ${signed(r.holdPct)}`}
        />
        <Tile label="Closed trades" value={String(r.closedTrades)} />
        <Tile label="Time in market" value={`${r.exposurePct.toFixed(0)}%`} />
        <Tile
          label="Period"
          value={period}
          sub={`${new Date(r.from * 1000).toLocaleDateString("en-GB")} – ${new Date(r.to * 1000).toLocaleDateString("en-GB")}`}
        />
      </div>
      {notes.length > 0 && (
        <ul className="space-y-1 border-t border-zinc-800 px-4 py-2.5 text-xs">
          {notes.map((n) => (
            <li key={n.text} className={n.warn ? "text-amber-300/90" : "text-zinc-400"}>
              {n.warn ? "⚠ " : "· "}
              {n.text}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
