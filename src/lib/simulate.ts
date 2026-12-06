import "server-only";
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
 */
export function windowFor(tf: Strategy["tf"], days: number | undefined, fromTs = 0) {
  const hour = Math.floor(Date.now() / 3_600_000) * 3600;
  const tradeFrom = fromTs > 0 ? fromTs : days ? hour - days * 86400 : 0;
  const since = tradeFrom > 0 ? Math.floor((tradeFrom - WARMUP_BARS * TF_SECONDS[tf]) / 3600) * 3600 : undefined;
  return { tradeFrom, since };
}

export async function simulate(s: Strategy, fromTs = 0): Promise<Simulation> {
  const { tradeFrom, since } = windowFor(s.tf, s.days, fromTs);
  const [pool, candles] = await Promise.all([poolInfo(s.pool), poolCandles(s.pool, s.tf, since)]);
  return { pool, candles, result: backtest(s, candles, tradeFrom) };
}
