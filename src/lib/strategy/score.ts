// Game-style summary of a backtest or run: APR, wins/losses and a slime tier.
import type { BacktestResult } from "./types";

export interface Tier {
  id: "S" | "A" | "B" | "C" | "D" | "egg";
  name: string;
  emoji: string;
  color: string; // tailwind text color
  ring: string; // css color for the badge
}

export const TIERS: Record<Tier["id"], Tier> = {
  S: { id: "S", name: "King Slime", emoji: "👑", color: "text-amber-300", ring: "#fbbf24" },
  A: { id: "A", name: "Gold Slime", emoji: "🥇", color: "text-yellow-300", ring: "#fde047" },
  B: { id: "B", name: "Silver Slime", emoji: "🥈", color: "text-slate-200", ring: "#cbd5e1" },
  C: { id: "C", name: "Bronze Slime", emoji: "🥉", color: "text-orange-300", ring: "#fdba74" },
  D: { id: "D", name: "Puddle", emoji: "💧", color: "text-sky-300", ring: "#7dd3fc" },
  egg: { id: "egg", name: "Egg", emoji: "🥚", color: "text-white/70", ring: "#ffffff55" },
};

export const MIN_TRADES = 3;

export interface Score {
  aprPct: number | null;
  days: number;
  wins: number;
  losses: number;
  vsHoldPct: number;
  /** 1..99 when ranked, 0 for an egg. */
  level: number;
  points: number;
  tier: Tier;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/**
 * Score = 0.35·win rate + 0.4·PnL + 0.25·(PnL − buy & hold) − 0.5·max drawdown (PnL terms clamped).
 * Fewer than 3 closed trades is not a track record yet: the slime stays an egg.
 */
export function scoreOf(r: BacktestResult): Score {
  const days = Math.max(0, (r.to - r.from) / 86400);
  const aprPct = days >= 1 ? (r.returnPct * 365) / days : null; // simple (not compounded) APR
  const wins = Math.round(((r.winRatePct ?? 0) * r.closedTrades) / 100);
  const vsHoldPct = r.returnPct - r.holdPct;
  const points =
    0.35 * (r.winRatePct ?? 0) + 0.4 * clamp(r.returnPct, -50, 100) + 0.25 * clamp(vsHoldPct, -50, 100) - 0.5 * r.maxDrawdownPct;
  let id: Tier["id"] = "egg";
  if (r.closedTrades >= MIN_TRADES) id = points >= 40 ? "S" : points >= 28 ? "A" : points >= 18 ? "B" : points >= 8 ? "C" : "D";
  return {
    aprPct,
    days,
    wins,
    losses: r.closedTrades - wins,
    vsHoldPct,
    level: id === "egg" ? 0 : Math.round(clamp(points + 30, 1, 99)),
    points: id === "egg" ? -1e9 : points,
    tier: TIERS[id],
  };
}
