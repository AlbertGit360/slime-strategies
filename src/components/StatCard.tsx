// Game-style stat card for a strategy's backtest or a run: win rate front and centre,
// a slime tier, and PnL / APR / drawdown / trades as stat bars.
import type { BacktestResult } from "@/lib/strategy/types";
import { MIN_TRADES, scoreOf, type Tier } from "@/lib/strategy/score";

const signed = (n: number, d = 1) => `${n > 0 ? "+" : ""}${n.toFixed(d)}%`;
const tone = (n: number) => (n > 0 ? "text-emerald-400" : n < 0 ? "text-rose-400" : "");
const fmtApr = (n: number | null) => (n === null ? "—" : Math.abs(n) >= 10000 ? `${n > 0 ? "+" : ""}${(n / 1000).toFixed(0)}K%` : signed(n, 0));

export function TierBadge({ tier, level, size = "md" }: { tier: Tier; level: number; size?: "sm" | "md" }) {
  const box = size === "sm" ? "h-9 w-9 text-sm" : "h-14 w-14 text-xl";
  return (
    <div className="flex items-center gap-2">
      <div
        className={`flex ${box} shrink-0 items-center justify-center rounded-full border-2 font-black ${tier.color}`}
        style={{ borderColor: tier.ring, boxShadow: `0 0 18px ${tier.ring}55`, background: `${tier.ring}18` }}
        title={`Tier ${tier.id === "egg" ? "unranked" : tier.id}`}
      >
        {tier.id === "egg" ? tier.emoji : tier.id}
      </div>
      <div className="leading-tight">
        <div className={`font-semibold ${tier.color} ${size === "sm" ? "text-sm" : ""}`}>
          {tier.id === "egg" ? "" : `${tier.emoji} `}
          {tier.name}
        </div>
        <div className="text-xs opacity-60">{tier.id === "egg" ? `needs ${MIN_TRADES}+ closed trades` : `Lv. ${level}`}</div>
      </div>
    </div>
  );
}

function WinRing({ pct, size }: { pct: number | null; size: number }) {
  const p = pct ?? 0;
  const color = pct === null ? "#ffffff22" : p >= 60 ? "#34d399" : p >= 45 ? "#a78bfa" : "#fb7185";
  return (
    <div
      className="relative flex shrink-0 items-center justify-center rounded-full"
      style={{ width: size, height: size, background: `conic-gradient(${color} ${p * 3.6}deg, #ffffff14 0deg)` }}
    >
      <div className="absolute inset-[7px] rounded-full bg-[#0f1528]" />
      <div className="relative text-center leading-none">
        <div className={`font-mono font-bold ${size > 100 ? "text-3xl" : "text-lg"}`}>{pct === null ? "—" : `${p.toFixed(0)}%`}</div>
        <div className="mt-1 text-[10px] tracking-widest opacity-60">WIN RATE</div>
      </div>
    </div>
  );
}

function Bar({ icon, label, value, valueClass, fill, color }: { icon: string; label: string; value: string; valueClass?: string; fill: number; color: string }) {
  return (
    <div>
      <div className="flex justify-between text-xs">
        <span className="opacity-70">
          {icon} {label}
        </span>
        <span className={`font-mono text-sm ${valueClass ?? ""}`}>{value}</span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full" style={{ width: `${Math.max(2, Math.min(100, fill))}%`, background: color }} />
      </div>
    </div>
  );
}

/** Full stat card: strategy page, run page, builder. */
export function StatCard({ r, label }: { r: BacktestResult; label: string }) {
  const s = scoreOf(r);
  const hp = Math.max(0, 100 - r.maxDrawdownPct);
  return (
    <div
      className="card relative overflow-hidden"
      style={{ borderColor: `${s.tier.ring}66`, background: `radial-gradient(120% 80% at 0% 0%, ${s.tier.ring}14, transparent 60%), rgba(255,255,255,0.03)` }}
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <TierBadge tier={s.tier} level={s.level} />
        <div className="text-right text-xs opacity-60">
          {label}
          <br />
          {s.days >= 1 ? `${s.days.toFixed(0)} days` : `${r.bars} bars`} · $1,000 paper capital
        </div>
      </div>
      <div className="grid items-center gap-6 sm:grid-cols-[150px_1fr]">
        <div className="flex flex-col items-center gap-2">
          <WinRing pct={r.winRatePct} size={140} />
          <div className="font-mono text-sm">
            <span className="text-emerald-400">{s.wins}W</span> <span className="opacity-40">·</span> <span className="text-rose-400">{s.losses}L</span>
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Bar icon="⚔️" label="PnL" value={signed(r.returnPct)} valueClass={tone(r.returnPct)} fill={Math.abs(r.returnPct)} color={r.returnPct >= 0 ? "#34d399" : "#fb7185"} />
          <Bar
            icon="📈"
            label="APR"
            value={fmtApr(s.aprPct)}
            valueClass={tone(s.aprPct ?? 0)}
            fill={Math.abs(s.aprPct ?? 0) / 5}
            color={(s.aprPct ?? 0) >= 0 ? "#34d399" : "#fb7185"}
          />
          <Bar icon="🛡️" label="HP (100 − max drawdown)" value={`-${r.maxDrawdownPct.toFixed(1)}%`} fill={hp} color={hp >= 80 ? "#34d399" : hp >= 60 ? "#facc15" : "#fb7185"} />
          <Bar icon="🎯" label="Closed trades" value={String(r.closedTrades)} fill={(r.closedTrades / 30) * 100} color="#a78bfa" />
          <Bar icon="🆚" label="vs buy & hold" value={signed(s.vsHoldPct)} valueClass={tone(s.vsHoldPct)} fill={Math.abs(s.vsHoldPct)} color={s.vsHoldPct >= 0 ? "#34d399" : "#fb7185"} />
          <Bar icon="⏱️" label="Time in market" value={`${r.exposurePct.toFixed(0)}%`} fill={r.exposurePct} color="#60a5fa" />
        </div>
      </div>
    </div>
  );
}

/** Compact stat strip for gallery cards. */
export function MiniStats({ r }: { r: BacktestResult }) {
  const s = scoreOf(r);
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <TierBadge tier={s.tier} level={s.level} size="sm" />
        <WinRing pct={r.winRatePct} size={64} />
      </div>
      <div className="grid grid-cols-4 gap-1 text-center">
        {(
          [
            ["PnL", signed(r.returnPct), tone(r.returnPct)],
            ["APR", fmtApr(s.aprPct), tone(s.aprPct ?? 0)],
            ["Max DD", `-${r.maxDrawdownPct.toFixed(0)}%`, ""],
            ["Trades", String(r.closedTrades), ""],
          ] as const
        ).map(([k, v, c]) => (
          <div key={k} className="rounded bg-white/5 px-1 py-1">
            <div className="text-[10px] opacity-60">{k}</div>
            <div className={`font-mono text-xs ${c}`}>{v}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
