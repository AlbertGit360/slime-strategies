// A strategy is a template plus its parameters, applied to one Solana pool on one timeframe.
// It is plain data so it can be stored in an NFT and re-run by anyone.

export type Timeframe = "15m" | "1h" | "4h" | "1d";
export const TIMEFRAMES: Timeframe[] = ["15m", "1h", "4h", "1d"];
export const TF_SECONDS: Record<Timeframe, number> = { "15m": 900, "1h": 3600, "4h": 14400, "1d": 86400 };

/** [time (unix seconds), open, high, low, close, volume USD], oldest first. */
export type Candle = [number, number, number, number, number, number];

export type TemplateId = "breakout" | "dip" | "grid" | "dca" | "custom";

/** Backtest window in days. Absent: the latest 1000 candles (strategies minted before periods existed). */
export const PERIODS = [30, 90, 365, 730, 3650] as const;
export const PERIOD_LABEL: Record<number, string> = {
  30: "30 days",
  90: "90 days",
  365: "1 year",
  730: "2 years",
  3650: "Max",
};

/**
 * Custom strategy conditions, compact so they fit in the NFT's metadata URI.
 *  ["rsi", len, op, level]           RSI(len) below (op 0) / above (op 1) level
 *  ["ma", kind, len, op]             close below (0) / above (1) EMA (kind 0) or SMA (kind 1) of len
 *  ["cross", kind, fast, slow, dir]  fast MA crosses above (dir 1) / below (dir 0) slow MA
 *  ["brk", n, dir]                   close above the n-bar high (dir 1) / below the n-bar low (dir 0)
 *  ["vol", n, mult]                  volume above mult x its n-bar average
 *  ["chg", n, op, pct]               change over n bars below (0) / above (1) pct %
 */
export type Condition =
  | ["rsi", number, number, number]
  | ["ma", number, number, number]
  | ["cross", number, number, number, number]
  | ["brk", number, number]
  | ["vol", number, number]
  | ["chg", number, number, number];

export interface CustomRules {
  entry: Condition[];
  entryAll: boolean; // true = AND, false = OR
  exit: Condition[];
  exitAll: boolean;
}

export interface Strategy {
  v: 1;
  name: string;
  template: TemplateId;
  pool: string; // Solana pool address (CoinGecko onchain id without the "solana_" prefix)
  tf: Timeframe;
  params: Record<string, number>;
  feePct: number; // per trade side: pool fee + slippage
  days?: number; // backtest window, see PERIODS
  custom?: CustomRules; // only for template "custom"
}

export interface Trade {
  t: number;
  side: "buy" | "sell";
  price: number;
  qty: number;
  usd: number;
  reason: string;
  /** Sells only: proceeds after fees minus the cost of the sold part. */
  pnl?: number;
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
  /** Position still open at the end: its cost and its unrealised result after the exit fee (USD). */
  openCostUsd: number;
  openPnlUsd: number;
  /** Whether the rules can close a trade at a loss (a stop, a trailing stop or exit rules). */
  lossExit: boolean;
  /** Share of realised profit made by the 3 best trades (0..1), null with fewer than 4 winning trades. */
  top3Share: number | null;
  bars: number;
  from: number;
  to: number;
}
