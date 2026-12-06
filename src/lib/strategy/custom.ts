// Custom strategies: condition blocks, their validation, defaults and evaluation.
import { ema, rsi } from "./indicators";
import type { Candle, Condition, CustomRules } from "./types";

export const MAX_CONDITIONS = 4;

export const CONDITION_KINDS: { kind: Condition[0]; label: string; make: () => Condition }[] = [
  { kind: "rsi", label: "RSI level", make: () => ["rsi", 14, 0, 30] },
  { kind: "ma", label: "Price vs moving average", make: () => ["ma", 0, 50, 1] },
  { kind: "cross", label: "Moving-average cross", make: () => ["cross", 0, 12, 26, 1] },
  { kind: "brk", label: "Breakout of N-bar high / low", make: () => ["brk", 24, 1] },
  { kind: "vol", label: "Volume spike", make: () => ["vol", 20, 2] },
  { kind: "chg", label: "Price change over N bars", make: () => ["chg", 12, 1, 5] },
];

export const defaultCustom = (): CustomRules => ({
  entry: [["cross", 0, 12, 26, 1], ["ma", 0, 100, 1]],
  entryAll: true,
  exit: [["cross", 0, 12, 26, 0], ["rsi", 14, 1, 75]],
  exitAll: false,
});

const int = (v: unknown, lo: number, hi: number) => Math.round(Math.min(hi, Math.max(lo, Number(v) || lo)));
const real = (v: unknown, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(Number(v)) ? Number(v) : lo));
const bit = (v: unknown) => (Number(v) ? 1 : 0);

/** Clamp one condition to safe ranges; null if it is not a known block. */
export function cleanCondition(c: unknown): Condition | null {
  if (!Array.isArray(c)) return null;
  switch (c[0]) {
    case "rsi":
      return ["rsi", int(c[1], 2, 100), bit(c[2]), real(c[3], 1, 99)];
    case "ma":
      return ["ma", bit(c[1]), int(c[2], 2, 400), bit(c[3])];
    case "cross": {
      const fast = int(c[2], 2, 300);
      return ["cross", bit(c[1]), fast, int(c[3], fast + 1, 400), bit(c[4])];
    }
    case "brk":
      return ["brk", int(c[1], 2, 400), bit(c[2])];
    case "vol":
      return ["vol", int(c[1], 2, 400), real(c[2], 1, 50)];
    case "chg":
      return ["chg", int(c[1], 1, 400), bit(c[2]), real(c[3], -99, 1000)];
    default:
      return null;
  }
}

export function cleanCustom(r: unknown): CustomRules {
  const o = (r ?? {}) as Partial<CustomRules>;
  const list = (x: unknown) =>
    (Array.isArray(x) ? x : [])
      .map(cleanCondition)
      .filter((c): c is Condition => c !== null)
      .slice(0, MAX_CONDITIONS);
  const entry = list(o.entry);
  if (!entry.length) throw new Error("custom strategy needs at least one entry condition");
  return { entry, entryAll: !!o.entryAll, exit: list(o.exit), exitAll: !!o.exitAll };
}

/** Compact form for the URI: [entry, entryAll, exit, exitAll]. */
export const packCustom = (r: CustomRules) => [r.entry, r.entryAll ? 1 : 0, r.exit, r.exitAll ? 1 : 0];
export const unpackCustom = (a: unknown): CustomRules => {
  const [entry, entryAll, exit, exitAll] = Array.isArray(a) ? a : [];
  return cleanCustom({ entry, entryAll: !!entryAll, exit, exitAll: !!exitAll });
};

function sma(values: number[], len: number): (number | null)[] {
  let sum = 0;
  return values.map((v, i) => {
    sum += v;
    if (i >= len) sum -= values[i - len];
    return i >= len - 1 ? sum / len : null;
  });
}

/** Returns a function telling whether a condition holds on bar i (decided on that bar's close). */
export function compileCondition(c: Condition, candles: Candle[]): (i: number) => boolean {
  const close = candles.map((x) => x[4]);
  switch (c[0]) {
    case "rsi": {
      const r = rsi(close, c[1]);
      return (i) => r[i] != null && (c[2] ? (r[i] as number) > c[3] : (r[i] as number) < c[3]);
    }
    case "ma": {
      const m = c[1] ? sma(close, c[2]) : ema(close, c[2]);
      return (i) => m[i] != null && (c[3] ? close[i] > (m[i] as number) : close[i] < (m[i] as number));
    }
    case "cross": {
      const f = c[1] ? sma(close, c[2]) : ema(close, c[2]);
      const s = c[1] ? sma(close, c[3]) : ema(close, c[3]);
      return (i) => {
        if (i < 1 || f[i] == null || s[i] == null || f[i - 1] == null || s[i - 1] == null) return false;
        const now = (f[i] as number) - (s[i] as number);
        const before = (f[i - 1] as number) - (s[i - 1] as number);
        return c[4] ? before <= 0 && now > 0 : before >= 0 && now < 0;
      };
    }
    case "brk":
      return (i) => {
        if (i < c[1]) return false;
        let hi = -Infinity;
        let lo = Infinity;
        for (let j = i - c[1]; j < i; j++) {
          hi = Math.max(hi, candles[j][2]);
          lo = Math.min(lo, candles[j][3]);
        }
        return c[2] ? close[i] > hi : close[i] < lo;
      };
    case "vol": {
      const vol = candles.map((x) => x[5] ?? 0);
      const avg = sma(vol, c[1]);
      return (i) => i > 0 && avg[i - 1] != null && (avg[i - 1] as number) > 0 && vol[i] > c[2] * (avg[i - 1] as number);
    }
    case "chg":
      return (i) => {
        if (i < c[1] || close[i - c[1]] <= 0) return false;
        const ch = (close[i] / close[i - c[1]] - 1) * 100;
        return c[2] ? ch > c[3] : ch < c[3];
      };
  }
}

export function compileGroup(conds: Condition[], all: boolean, candles: Candle[]): (i: number) => boolean {
  const fs = conds.map((c) => compileCondition(c, candles));
  if (!fs.length) return () => false;
  return all ? (i) => fs.every((f) => f(i)) : (i) => fs.some((f) => f(i));
}

const MA = ["EMA", "SMA"];
export function conditionText(c: Condition): string {
  switch (c[0]) {
    case "rsi":
      return `RSI(${c[1]}) ${c[2] ? "above" : "below"} ${c[3]}`;
    case "ma":
      return `close ${c[3] ? "above" : "below"} ${MA[c[1]]}(${c[2]})`;
    case "cross":
      return `${MA[c[1]]}(${c[2]}) crosses ${c[4] ? "above" : "below"} ${MA[c[1]]}(${c[3]})`;
    case "brk":
      return c[2] ? `close above the ${c[1]}-candle high` : `close below the ${c[1]}-candle low`;
    case "vol":
      return `volume above ${c[2]}× its ${c[1]}-candle average`;
    case "chg":
      return `${c[1]}-candle change ${c[2] ? "above" : "below"} ${c[3]}%`;
  }
}

export const conditionCount = (r?: CustomRules) => (r ? r.entry.length + r.exit.length : 0);
