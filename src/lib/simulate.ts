import "server-only";
import { io } from "next/cache";
import { backtest } from "./strategy/engine";
import { poolCandles, poolInfo, type PoolInfo } from "./pools";
import { TF_SECONDS, type BacktestResult, type Candle, type Strategy } from "./strategy/types";

export interface Simulation {
  pool: PoolInfo;
  candles: Candle[];
  result: BacktestResult;
}

/** Candles kept before the trading window so indicators are warmed up. */
const WARMUP_BARS = 400;

/**
 * Fetch the pool's CoinGecko candles and run the strategy on them.
 * - a run (`fromTs` > 0) trades from its start; candles before it only warm up indicators;
 * - a strategy with a period trades over its last `days` days;
 * - an older strategy without a period uses the latest 1000 candles.
 * The window start is rounded to the hour so cached CoinGecko pages are reused.
 * `untilTs` > 0 ends the window there (e.g. a strategy's mint time), so the result stays fixed.
 */
export function windowFor(tf: Strategy["tf"], days: number | undefined, fromTs = 0, untilTs = 0) {
  const hour = Math.floor((untilTs > 0 ? untilTs * 1000 : Date.now()) / 3_600_000) * 3600;
  const tradeFrom = fromTs > 0 ? fromTs : days ? hour - days * 86400 : 0;
  const start = tradeFrom > 0 ? tradeFrom - WARMUP_BARS * TF_SECONDS[tf] : untilTs > 0 ? hour - 1000 * TF_SECONDS[tf] : 0;
  const since = start > 0 ? Math.floor(start / 3600) * 3600 : undefined;
  return { tradeFrom, since, until: untilTs > 0 ? hour : 0 };
}

export async function simulate(s: Strategy, fromTs = 0, untilTs = 0): Promise<Simulation> {
  // The window is measured from now: render it per request, not into the prerendered shell.
  await io();
  const { tradeFrom, since, until } = windowFor(s.tf, s.days, fromTs, untilTs);
  const [pool, all] = await Promise.all([poolInfo(s.pool), poolCandles(s.pool, s.tf, since)]);
  const candles = until > 0 ? all.filter((c) => c[0] < until) : all;
  return { pool, candles, result: backtest(s, candles, tradeFrom) };
}
