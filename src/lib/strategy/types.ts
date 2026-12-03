// A strategy is a template plus its parameters, applied to one Solana pool on one timeframe.
// It is plain data so it can be stored in an NFT and re-run by anyone.

export type Timeframe = "15m" | "1h" | "4h" | "1d";
export const TIMEFRAMES: Timeframe[] = ["15m", "1h", "4h", "1d"];
export const TF_SECONDS: Record<Timeframe, number> = { "15m": 900, "1h": 3600, "4h": 14400, "1d": 86400 };

/** [time (unix seconds), open, high, low, close, volume USD], oldest first. */
export type Candle = [number, number, number, number, number, number];

export type TemplateId = "breakout" | "dip" | "grid" | "dca";

export interface Strategy {
  v: 1;
  name: string;
  template: TemplateId;
  pool: string; // Solana pool address (CoinGecko onchain id without the "solana_" prefix)
  tf: Timeframe;
  params: Record<string, number>;
  feePct: number; // per trade side: pool fee + slippage
}

export interface Trade {
  t: number;
  side: "buy" | "sell";
  price: number;
  qty: number;
  usd: number;
  reason: string;
}

export interface BacktestResult {
  trades: Trade[];
  equity: { t: number; v: number }[];
  startCapital: number;
  endEquity: number;
  returnPct: number;
  holdPct: number;
  maxDrawdownPct: number;
  closedTrades: number;
  winRatePct: number | null;
  exposurePct: number;
  bars: number;
  from: number;
  to: number;
}
