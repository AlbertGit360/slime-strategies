import type { TemplateId } from "./types";

export interface ParamSpec {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  def: number;
  hint?: string;
}

export interface Template {
  id: TemplateId;
  title: string;
  summary: string;
  params: ParamSpec[];
}

export const TEMPLATES: Template[] = [
  {
    id: "breakout",
    title: "Breakout",
    summary: "Buys when the price closes above the highest high of the last N bars, rides it with a trailing stop.",
    params: [
      { key: "lookback", label: "Breakout lookback (bars)", min: 5, max: 200, step: 1, def: 24 },
      { key: "trailPct", label: "Trailing stop %", min: 1, max: 60, step: 0.5, def: 12 },
      { key: "tpPct", label: "Take profit % (0 = off)", min: 0, max: 500, step: 1, def: 0 },
    ],
  },
  {
    id: "dip",
    title: "Trend dip",
    summary: "In an uptrend (price above its EMA), buys oversold dips by RSI and sells when RSI recovers.",
    params: [
      { key: "emaLen", label: "Trend EMA length", min: 5, max: 300, step: 1, def: 50 },
      { key: "rsiLen", label: "RSI length", min: 2, max: 50, step: 1, def: 14 },
      { key: "rsiBuy", label: "Buy when RSI below", min: 5, max: 50, step: 1, def: 30 },
      { key: "rsiSell", label: "Sell when RSI above", min: 50, max: 95, step: 1, def: 65 },
      { key: "stopPct", label: "Stop loss %", min: 1, max: 60, step: 0.5, def: 15 },
    ],
  },
  {
    id: "grid",
    title: "Grid",
    summary: "Places buy levels below the start price and sells each filled level one step higher. Works best in a range.",
    params: [
      { key: "levels", label: "Grid levels", min: 2, max: 30, step: 1, def: 8 },
      { key: "stepPct", label: "Step between levels %", min: 0.5, max: 30, step: 0.5, def: 4 },
      { key: "stopPct", label: "Stop below lowest level %", min: 0, max: 80, step: 1, def: 15, hint: "0 = no stop" },
    ],
  },
  {
    id: "dca",
    title: "DCA",
    summary: "Buys a fixed slice every N bars and sells everything once the position is up by the target.",
    params: [
      { key: "everyBars", label: "Buy every N bars", min: 1, max: 200, step: 1, def: 12 },
      { key: "slicePct", label: "Slice size % of capital", min: 1, max: 50, step: 1, def: 10 },
      { key: "tpPct", label: "Sell all at profit %", min: 1, max: 500, step: 1, def: 25 },
      // Appended last: strategies minted before it decode with the default 0 (no stop), unchanged.
      { key: "stopPct", label: "Stop loss % (0 = off)", min: 0, max: 80, step: 1, def: 0, hint: "0 = no stop" },
    ],
  },
  {
    id: "custom",
    title: "Custom",
    summary: "Your own rules: combine RSI, moving averages, crosses, breakouts, volume and price change with AND / OR.",
    params: [
      { key: "stopPct", label: "Stop loss % (0 = off)", min: 0, max: 80, step: 0.5, def: 10 },
      { key: "tpPct", label: "Take profit % (0 = off)", min: 0, max: 500, step: 1, def: 25 },
      { key: "trailPct", label: "Trailing stop % (0 = off)", min: 0, max: 60, step: 0.5, def: 0 },
    ],
  },
];

export const templateById = (id: string) => TEMPLATES.find((t) => t.id === id);

export function defaultParams(id: TemplateId): Record<string, number> {
  return Object.fromEntries(templateById(id)!.params.map((p) => [p.key, p.def]));
}

/** Clamp params to the template's ranges, dropping unknown keys. */
export function cleanParams(id: TemplateId, params: Record<string, unknown>): Record<string, number> {
  const t = templateById(id);
  if (!t) throw new Error("unknown template");
  return Object.fromEntries(
    t.params.map((p) => {
      const n = Number(params[p.key]);
      return [p.key, Number.isFinite(n) ? Math.min(p.max, Math.max(p.min, n)) : p.def];
    }),
  );
}
