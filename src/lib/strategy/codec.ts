// Strategy <-> compact string. The string is the last path segment of the NFT's metadata URI,
// so the rules live on-chain and the metadata server only renders them.

import { cleanParams, templateById } from "./templates";
import { packCustom, unpackCustom } from "./custom";
import { PERIODS, TIMEFRAMES, type Strategy, type TemplateId, type Timeframe } from "./types";

const POOL_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

function b64urlEncode(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  bytes.forEach((x) => (bin += String.fromCharCode(x)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64urlDecode(s: string): string {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export function encodeStrategy(s: Strategy): string {
  const t = templateById(s.template)!;
  // Params as an ordered array in template order keeps the URI short.
  const compact: unknown[] = [1, s.template, s.pool, s.tf, s.feePct, t.params.map((p) => s.params[p.key])];
  // Optional tail: backtest window in days, then the custom rules. Older strategies have neither.
  if (s.days || s.custom) compact.push(s.days ?? 0);
  if (s.template === "custom") compact.push(packCustom(s.custom!));
  return b64urlEncode(JSON.stringify(compact));
}

export function decodeStrategy(code: string, name = ""): Strategy {
  const a = JSON.parse(b64urlDecode(code));
  if (!Array.isArray(a) || a[0] !== 1) throw new Error("unsupported strategy version");
  const [, template, pool, tf, feePct, values, days, custom] = a;
  const t = templateById(String(template));
  if (!t) throw new Error("unknown template");
  if (!POOL_RE.test(String(pool))) throw new Error("bad pool address");
  if (!TIMEFRAMES.includes(tf)) throw new Error("bad timeframe");
  const fee = Number(feePct);
  if (!Number.isFinite(fee) || fee < 0 || fee > 10) throw new Error("bad fee");
  const raw = Object.fromEntries(t.params.map((p, i) => [p.key, Array.isArray(values) ? values[i] : undefined]));
  const out: Strategy = {
    v: 1,
    name,
    template: t.id as TemplateId,
    pool: String(pool),
    tf: tf as Timeframe,
    feePct: fee,
    params: cleanParams(t.id, raw),
  };
  if (days) {
    if (!(PERIODS as readonly number[]).includes(Number(days))) throw new Error("bad period");
    out.days = Number(days);
  }
  if (t.id === "custom") out.custom = unpackCustom(custom);
  return out;
}

export const isPoolAddress = (s: string) => POOL_RE.test(s);
