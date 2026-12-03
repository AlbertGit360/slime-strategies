import "server-only";
import { backtest } from "./strategy/engine";
import { poolCandles, poolInfo, type PoolInfo } from "./pools";
import type { BacktestResult, Candle, Strategy } from "./strategy/types";

export interface Simulation {
  pool: PoolInfo;
  candles: Candle[];
  result: BacktestResult;
}

/** Fetch the pool's CoinGecko candles and run the strategy on them, trading from `fromTs`. */
export async function simulate(s: Strategy, fromTs = 0): Promise<Simulation> {
  const [pool, candles] = await Promise.all([poolInfo(s.pool), poolCandles(s.pool, s.tf)]);
  return { pool, candles, result: backtest(s, candles, fromTs) };
}
