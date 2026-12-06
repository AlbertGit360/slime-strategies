import "server-only";
import { backtest } from "./strategy/engine";
import { MAX_CANDLES, poolCandles, poolInfo } from "./pools";
import { windowFor } from "./simulate";
import { scoreOf, MIN_TRADES } from "./strategy/score";
import { TF_SECONDS, TIMEFRAMES, type Candle, type Strategy, type TemplateId, type Timeframe } from "./strategy/types";

// Settings search: run a grid of parameter sets for every strategy type and timeframe on the
// pool's CoinGecko candles and return the best ones by leaderboard score. One fetch per timeframe,
// everything else is local, so it costs 4 API calls whatever the grid size.

const GRID: Record<Exclude<TemplateId, "custom">, Record<string, number[]>> = {
  breakout: { lookback: [12, 24, 48, 96], trailPct: [5, 8, 12, 20], tpPct: [0, 15, 40] },
  dip: { emaLen: [20, 50, 100, 200], rsiLen: [14], rsiBuy: [25, 30, 35, 40], rsiSell: [55, 65, 75], stopPct: [8, 15] },
  grid: { levels: [5, 10, 20], stepPct: [1, 2, 4, 8], stopPct: [0, 10, 25] },
  dca: { everyBars: [6, 12, 24, 48], slicePct: [5, 10, 20], tpPct: [5, 10, 25, 50] },
};

function combos(g: Record<string, number[]>): Record<string, number>[] {
  return Object.entries(g).reduce<Record<string, number>[]>(
    (acc, [k, vals]) => acc.flatMap((c) => vals.map((v) => ({ ...c, [k]: v }))),
    [{}],
  );
}

export interface TuneResult {
  template: TemplateId;
  from: number;
  tf: Timeframe;
  params: Record<string, number>;
  returnPct: number;
  holdPct: number;
  winRatePct: number | null;
  maxDrawdownPct: number;
  closedTrades: number;
  aprPct: number | null;
  days: number;
}

/** Timeframes whose candles for `days` fit in one backtest. */
export const timeframesFor = (days?: number) => TIMEFRAMES.filter((tf) => !days || (days * 86400) / TF_SECONDS[tf] <= MAX_CANDLES);

export async function tune(pool: string, feePct: number, days?: number) {
  const info = await poolInfo(pool);
  const series = await Promise.all(
    timeframesFor(days).map(async (tf) => {
      const w = windowFor(tf, days);
      return [tf, await poolCandles(pool, tf, w.since).catch(() => [] as Candle[]), w.tradeFrom] as const;
    }),
  );
  const out: (TuneResult & { points: number })[] = [];
  let tested = 0;
  for (const [tf, candles, tradeFrom] of series) {
    if (candles.length < 50) continue;
    for (const template of Object.keys(GRID) as (keyof typeof GRID)[]) {
      let best: (TuneResult & { points: number }) | null = null;
      for (const params of combos(GRID[template])) {
        const s: Strategy = { v: 1, name: "", template, pool, tf, feePct, params, ...(days ? { days } : {}) };
        const r = backtest(s, candles, tradeFrom);
        tested++;
        if (r.closedTrades < MIN_TRADES) continue;
        const sc = scoreOf(r);
        if (!best || sc.points > best.points)
          best = {
            template,
            from: r.from,
            tf,
            params,
            points: sc.points,
            returnPct: r.returnPct,
            holdPct: r.holdPct,
            winRatePct: r.winRatePct,
            maxDrawdownPct: r.maxDrawdownPct,
            closedTrades: r.closedTrades,
            aprPct: sc.aprPct,
            days: sc.days,
          };
      }
      if (best) out.push(best);
    }
  }
  out.sort((a, b) => b.points - a.points);
  return { pool: info, tested, results: out.slice(0, 5).map((r) => ({ ...r, points: undefined })) };
}
