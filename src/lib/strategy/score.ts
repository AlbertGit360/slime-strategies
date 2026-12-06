// Derived metrics for a backtest or run: APR, wins/losses and the leaderboard score.
import type { BacktestResult } from "./types";

export const MIN_TRADES = 3;

export interface Score {
  aprPct: number | null;
  days: number;
  wins: number;
  losses: number;
  vsHoldPct: number;
  /** Leaderboard score; -Infinity-like when there are fewer than MIN_TRADES closed trades. */
  points: number;
  ranked: boolean;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/**
 * Leaderboard score = 0.35·win rate + 0.4·PnL + 0.25·(PnL − buy & hold) − 0.5·max drawdown
 * (PnL terms clamped so one lucky pump does not dominate). Fewer than 3 closed trades is unranked.
 */
export function scoreOf(r: BacktestResult): Score {
  const days = Math.max(0, (r.to - r.from) / 86400);
  const aprPct = days >= 1 ? (r.returnPct * 365) / days : null; // simple (not compounded) APR
  const wins = Math.round(((r.winRatePct ?? 0) * r.closedTrades) / 100);
  const vsHoldPct = r.returnPct - r.holdPct;
  const ranked = r.closedTrades >= MIN_TRADES;
  const points =
    0.35 * (r.winRatePct ?? 0) + 0.4 * clamp(r.returnPct, -50, 100) + 0.25 * clamp(vsHoldPct, -50, 100) - 0.5 * r.maxDrawdownPct;
  return { aprPct, days, wins, losses: r.closedTrades - wins, vsHoldPct, points: ranked ? points : -1e9 + points, ranked };
}
