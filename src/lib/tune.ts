import "server-only";
import { backtest } from "./strategy/engine";
import { MAX_CANDLES, poolCandles, poolInfo } from "./pools";
import { windowFor } from "./simulate";
import { scoreOf, MIN_TRADES } from "./strategy/score";
import {
  TF_SECONDS,
  TIMEFRAMES,
  type BacktestResult,
  type Candle,
  type Strategy,
  type TemplateId,
  type Timeframe,
} from "./strategy/types";

// Settings search: run a grid of parameter sets for every strategy type and timeframe on the
// pool's CoinGecko candles. One fetch per timeframe, everything else is local, so it costs
// 4 API calls whatever the grid size.
//
// Out-of-sample check: the settings are picked on the first 2/3 of the period ("fit") and then
// judged on the last 1/3, which the pick never saw ("test"). Results are ranked by the test, so
// a setting that only fits the past (one lucky pump) does not come out on top.

const GRID: Record<Exclude<TemplateId, "custom">, Record<string, number[]>> = {
  breakout: { lookback: [12, 24, 48, 96], trailPct: [5, 8, 12, 20], tpPct: [0, 15, 40] },
  dip: { emaLen: [20, 50, 100, 200], rsiLen: [14], rsiBuy: [25, 30, 35, 40], rsiSell: [55, 65, 75], stopPct: [8, 15] },
  grid: { levels: [5, 10, 20], stepPct: [1, 2, 4, 8], stopPct: [0, 10, 25] },
  dca: { everyBars: [6, 12, 24, 48], slicePct: [5, 10, 20], tpPct: [5, 10, 25, 50], stopPct: [0, 15] },
};

function combos(g: Record<string, number[]>): Record<string, number>[] {
  return Object.entries(g).reduce<Record<string, number>[]>(
    (acc, [k, vals]) => acc.flatMap((c) => vals.map((v) => ({ ...c, [k]: v }))),
    [{}],
  );
}

/** Headline numbers of one backtest window. */
export interface TuneLeg {
  returnPct: number;
  holdPct: number;
  winRatePct: number | null;
  maxDrawdownPct: number;
  closedTrades: number;
}

const leg = (r: BacktestResult): TuneLeg => ({
  returnPct: r.returnPct,
  holdPct: r.holdPct,
  winRatePct: r.winRatePct,
  maxDrawdownPct: r.maxDrawdownPct,
  closedTrades: r.closedTrades,
});

/** A score that still orders results with fewer than MIN_TRADES trades (the test window is short). */
const rawPoints = (r: BacktestResult) => {
  const sc = scoreOf(r);
  return sc.ranked ? sc.points : sc.points + 1e9;
};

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
  /** When the test window starts (unix seconds), and the numbers of each window. */
  splitAt: number;
  fit: TuneLeg;
  test: TuneLeg;
  lossExit: boolean;
}

/** Timeframes whose candles for `days` fit in one backtest. */
export const timeframesFor = (days?: number) =>
  TIMEFRAMES.filter((tf) => !days || (days * 86400) / TF_SECONDS[tf] <= MAX_CANDLES);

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
    const startTs = Math.max(tradeFrom, candles[0][0]);
    const endTs = candles[candles.length - 1][0];
    const splitAt = startTs + Math.floor(((endTs - startTs) * 2) / 3);
    const fitCandles = candles.filter((c) => c[0] < splitAt);
    for (const template of Object.keys(GRID) as (keyof typeof GRID)[]) {
      // Pick on the fit window only.
      let pick: { params: Record<string, number>; points: number; fit: BacktestResult } | null = null;
      for (const params of combos(GRID[template])) {
        const s: Strategy = { v: 1, name: "", template, pool, tf, feePct, params, ...(days ? { days } : {}) };
        const r = backtest(s, fitCandles, tradeFrom);
        tested++;
        if (r.closedTrades < MIN_TRADES) continue;
        const points = scoreOf(r).points;
        if (!pick || points > pick.points) pick = { params, points, fit: r };
      }
      if (!pick) continue;
      // Then judge it on the unseen test window (earlier candles only warm up indicators),
      // and on the whole period for the headline numbers the strategy page will show.
      const s: Strategy = { v: 1, name: "", template, pool, tf, feePct, params: pick.params, ...(days ? { days } : {}) };
      const test = backtest(s, candles, splitAt);
      const full = backtest(s, candles, tradeFrom);
      const sc = scoreOf(full);
      out.push({
        template,
        from: full.from,
        tf,
        params: pick.params,
        points: rawPoints(test),
        returnPct: full.returnPct,
        holdPct: full.holdPct,
        winRatePct: full.winRatePct,
        maxDrawdownPct: full.maxDrawdownPct,
        closedTrades: full.closedTrades,
        aprPct: sc.aprPct,
        days: sc.days,
        splitAt,
        fit: leg(pick.fit),
        test: leg(test),
        lossExit: full.lossExit,
      });
    }
  }
  out.sort((a, b) => b.points - a.points);
  return { pool: info, tested, results: out.slice(0, 5).map((r) => ({ ...r, points: undefined })) };
}
