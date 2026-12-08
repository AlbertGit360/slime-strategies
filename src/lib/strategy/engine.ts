// Backtest / paper-trading engine. Pure and deterministic: the same strategy and candles
// always give the same trades, so anyone can re-run a published strategy and check it.
//
// Rules of the simulation:
// - Spot, long only, starting with START_CAPITAL USD.
// - Market decisions are made on a bar's close and filled at the NEXT bar's open (no look-ahead).
// - Grid orders are limit orders, filled at the level price when a later bar trades through it.
// - Every fill pays feePct (pool fee + slippage) on its side.

import { ema, rsi } from "./indicators";
import { compileGroup } from "./custom";
import type { BacktestResult, Candle, Strategy, Trade } from "./types";

export const START_CAPITAL = 1000;

interface Book {
  cash: number;
  qty: number;
  cost: number; // USD cost basis of the current qty
  trades: Trade[];
  wins: number;
  closed: number;
}

function buy(b: Book, t: number, price: number, usd: number, fee: number, reason: string) {
  usd = Math.min(usd, b.cash);
  if (usd <= 0.01 || price <= 0) return 0;
  const qty = (usd * (1 - fee)) / price;
  b.cash -= usd;
  b.qty += qty;
  b.cost += usd;
  b.trades.push({ t, side: "buy", price, qty, usd, reason });
  return qty;
}

function sell(b: Book, t: number, price: number, qty: number, fee: number, reason: string) {
  qty = Math.min(qty, b.qty);
  if (qty <= 0 || price <= 0) return;
  const usd = qty * price * (1 - fee);
  const costPart = b.qty > 0 ? (b.cost * qty) / b.qty : 0;
  b.cash += usd;
  b.cost -= costPart;
  b.qty -= qty;
  if (b.qty < 1e-12) {
    b.qty = 0;
    b.cost = 0;
  }
  b.closed++;
  if (usd > costPart) b.wins++;
  b.trades.push({ t, side: "sell", price, qty, usd, reason, pnl: usd - costPart });
}

/**
 * Run `s` over `candles` (oldest first). Trading starts at the first candle with time >= fromTs;
 * earlier candles are only used to warm up indicators.
 */
export function backtest(s: Strategy, candles: Candle[], fromTs = 0): BacktestResult {
  const fee = s.feePct / 100;
  const p = s.params;
  const b: Book = { cash: START_CAPITAL, qty: 0, cost: 0, trades: [], wins: 0, closed: 0 };
  const closes = candles.map((c) => c[4]);
  // A run that started after the last candle has nothing to trade yet (findIndex gives -1).
  const firstIdx = candles.findIndex((c) => c[0] >= fromTs);
  const start = firstIdx === -1 ? candles.length : Math.max(1, firstIdx);
  const equity: { t: number; v: number }[] = [];
  let exposed = 0;

  if (candles.length < 3 || start < 1 || start >= candles.length)
    return summarize(b, equity, candles, start, 0, lossExitOf(s), fee);

  // Pending market order decided on the previous close, filled at this bar's open.
  let pending: { side: "buy" | "sell"; usd?: number; reason: string } | null = null;

  const emaLine = s.template === "dip" ? ema(closes, p.emaLen) : [];
  const rsiLine = s.template === "dip" ? rsi(closes, p.rsiLen) : [];

  const customEntry = s.template === "custom" ? compileGroup(s.custom!.entry, s.custom!.entryAll, candles) : null;
  const customExit = s.template === "custom" ? compileGroup(s.custom!.exit, s.custom!.exitAll, candles) : null;

  // Breakout / dip state
  let peak = 0;
  let entry = 0;
  // DCA state
  let barsSinceBuy = Infinity;
  // Grid state
  let center = 0;
  let levels: { buy: number; qty: number; filledAt: number }[] = [];
  let gridStopped = false;
  const resetGrid = (price: number) => {
    center = price;
    levels = Array.from({ length: p.levels }, (_, i) => ({
      buy: center * Math.pow(1 - p.stepPct / 100, i + 1),
      qty: 0,
      filledAt: -1,
    }));
  };

  for (let i = start; i < candles.length; i++) {
    const [t, open, high, low, close] = candles[i];

    if (pending) {
      if (pending.side === "buy") {
        buy(b, t, open, pending.usd ?? b.cash, fee, pending.reason);
        entry = open;
        peak = open;
      } else {
        sell(b, t, open, b.qty, fee, pending.reason);
        if (s.template === "grid") levels.forEach((l) => ((l.qty = 0), (l.filledAt = -1)));
      }
      pending = null;
    }

    switch (s.template) {
      case "breakout": {
        const look = p.lookback;
        if (i - look < 0) break;
        let hh = -Infinity;
        for (let j = i - look; j < i; j++) hh = Math.max(hh, candles[j][2]);
        if (b.qty === 0) {
          if (close > hh) pending = { side: "buy", reason: `close above ${look}-bar high` };
        } else {
          peak = Math.max(peak, high);
          if (p.tpPct > 0 && close >= entry * (1 + p.tpPct / 100)) pending = { side: "sell", reason: "take profit" };
          else if (close <= peak * (1 - p.trailPct / 100)) pending = { side: "sell", reason: "trailing stop" };
        }
        break;
      }
      case "dip": {
        const e = emaLine[i];
        const r = rsiLine[i];
        if (e == null || r == null) break;
        if (b.qty === 0) {
          if (close > e && r < p.rsiBuy) pending = { side: "buy", reason: `RSI ${r.toFixed(0)} in uptrend` };
        } else if (r > p.rsiSell) pending = { side: "sell", reason: `RSI ${r.toFixed(0)}` };
        else if (close <= entry * (1 - p.stopPct / 100)) pending = { side: "sell", reason: "stop loss" };
        break;
      }
      case "custom": {
        if (b.qty === 0) {
          if (customEntry!(i)) pending = { side: "buy", reason: "entry rules" };
        } else {
          peak = Math.max(peak, high);
          if (p.tpPct > 0 && close >= entry * (1 + p.tpPct / 100)) pending = { side: "sell", reason: "take profit" };
          else if (p.stopPct > 0 && close <= entry * (1 - p.stopPct / 100)) pending = { side: "sell", reason: "stop loss" };
          else if (p.trailPct > 0 && close <= peak * (1 - p.trailPct / 100))
            pending = { side: "sell", reason: "trailing stop" };
          else if (customExit!(i)) pending = { side: "sell", reason: "exit rules" };
        }
        break;
      }
      case "dca": {
        barsSinceBuy++;
        const value = b.qty * close * (1 - fee);
        if (b.qty > 0 && value >= b.cost * (1 + p.tpPct / 100)) {
          pending = { side: "sell", reason: "target reached" };
          barsSinceBuy = Infinity;
        } else if (b.qty > 0 && p.stopPct > 0 && value <= b.cost * (1 - p.stopPct / 100)) {
          pending = { side: "sell", reason: "stop loss" };
          barsSinceBuy = Infinity;
        } else if (barsSinceBuy >= p.everyBars && b.cash > 0.01) {
          pending = { side: "buy", usd: (START_CAPITAL * p.slicePct) / 100, reason: "scheduled buy" };
          barsSinceBuy = 0;
        }
        break;
      }
      case "grid": {
        if (gridStopped) break;
        if (center === 0) {
          resetGrid(open);
          break; // orders are live from the next bar
        }
        const slice = START_CAPITAL / p.levels;
        // Sells first: only levels filled on an earlier bar.
        for (const l of levels) {
          const target = l.buy * (1 + p.stepPct / 100);
          if (l.qty > 0 && l.filledAt < i && high >= target) {
            sell(b, t, target, l.qty, fee, "grid sell");
            l.qty = 0;
            l.filledAt = -1;
          }
        }
        for (const l of levels) {
          if (l.qty === 0 && low <= l.buy && b.cash > 0.01) {
            l.qty = buy(b, t, l.buy, slice, fee, "grid buy");
            l.filledAt = i;
          }
        }
        const lowest = levels[levels.length - 1].buy;
        if (p.stopPct > 0 && b.qty > 0 && close < lowest * (1 - p.stopPct / 100)) {
          pending = { side: "sell", reason: "grid stop" };
          gridStopped = true;
        } else if (b.qty === 0 && close > center * (1 + p.stepPct / 100)) {
          resetGrid(close); // price ran away up: move the grid
        }
        break;
      }
    }

    if (b.qty > 0) exposed++;
    equity.push({ t, v: b.cash + b.qty * close });
  }

  return summarize(b, equity, candles, start, exposed, lossExitOf(s), fee);
}

/** Can the rules close a trade at a loss? DCA and grid without a stop only ever sell above cost. */
export function lossExitOf(s: Strategy): boolean {
  const p = s.params;
  switch (s.template) {
    case "breakout":
    case "dip":
      return true;
    case "grid":
    case "dca":
      return (p.stopPct ?? 0) > 0;
    case "custom":
      return (p.stopPct ?? 0) > 0 || (p.trailPct ?? 0) > 0 || (s.custom?.exit.length ?? 0) > 0;
  }
}

function summarize(
  b: Book,
  equity: { t: number; v: number }[],
  candles: Candle[],
  start: number,
  exposed: number,
  lossExit: boolean,
  fee: number,
): BacktestResult {
  const lastClose = candles.length ? candles[candles.length - 1][4] : 0;
  const openPnlUsd = b.qty > 0 ? b.qty * lastClose * (1 - fee) - b.cost : 0;
  const gains = b.trades
    .map((x) => x.pnl ?? 0)
    .filter((x) => x > 0)
    .sort((x, y) => y - x);
  const gross = gains.reduce((a, x) => a + x, 0);
  const top3Share = gains.length >= 4 && gross > 0 ? (gains[0] + gains[1] + gains[2]) / gross : null;
  const last = candles[candles.length - 1];
  const first = candles[start] ?? last;
  const endEquity = equity.length ? equity[equity.length - 1].v : START_CAPITAL;
  let peak = START_CAPITAL;
  let mdd = 0;
  for (const e of equity) {
    peak = Math.max(peak, e.v);
    mdd = Math.max(mdd, (peak - e.v) / peak);
  }
  return {
    trades: b.trades,
    equity,
    startCapital: START_CAPITAL,
    endEquity,
    returnPct: (endEquity / START_CAPITAL - 1) * 100,
    holdPct: first && last ? (last[4] / first[1] - 1) * 100 : 0,
    maxDrawdownPct: mdd * 100,
    closedTrades: b.closed,
    winRatePct: b.closed ? (b.wins / b.closed) * 100 : null,
    exposurePct: equity.length ? (exposed / equity.length) * 100 : 0,
    openCostUsd: b.qty > 0 ? b.cost : 0,
    openPnlUsd,
    lossExit,
    top3Share,
    bars: equity.length,
    from: first?.[0] ?? 0,
    to: last?.[0] ?? 0,
  };
}
