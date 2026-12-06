import "server-only";
import { backtest } from "./strategy/engine";
import { poolCandles, poolInfo } from "./pools";
import { scoreOf, MIN_TRADES } from "./strategy/score";
import { TIMEFRAMES, type Candle, type Strategy, type TemplateId, type Timeframe } from "./strategy/types";

// Settings search: run a grid of parameter sets for every strategy type and timeframe on the
// pool's CoinGecko candles and return the best ones by leaderboard score. One fetch per timeframe,
// everything else is local, so it costs 4 API calls whatever the grid size.

const GRID: Record<TemplateId, Record<string, number[]>> = {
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

export async function tune(pool: string, feePct: number) {
  const info = await poolInfo(pool);
  const series = await Promise.all(TIMEFRAMES.map(async (tf) => [tf, await poolCandles(pool, tf).catch(() => [] as Candle[])] as const));
  const out: (TuneResult & { points: number })[] = [];
  let tested = 0;
  for (const [tf, candles] of series) {
    if (candles.length < 50) continue;
    for (const template of Object.keys(GRID) as TemplateId[]) {
      let best: (TuneResult & { points: number }) | null = null;
      for (const params of combos(GRID[template])) {
        const s: Strategy = { v: 1, name: "", template, pool, tf, feePct, params };
        const r = backtest(s, candles);
        tested++;
        if (r.closedTrades < MIN_TRADES) continue;
        const sc = scoreOf(r);
        if (!best || sc.points > best.points)
          best = {
            template,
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
