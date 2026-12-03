// Smoke test: fetch real candles for a trending Solana pool and run every template.
// Usage: npx tsx scripts/smoke-backtest.mts   (reads COINGECKO_API_KEY from .env.local)
import { readFileSync } from "node:fs";
import { backtest } from "../src/lib/strategy/engine";
import { decodeStrategy, encodeStrategy } from "../src/lib/strategy/codec";
import { TEMPLATES, defaultParams } from "../src/lib/strategy/templates";
import type { Candle, Strategy } from "../src/lib/strategy/types";

const env = readFileSync(".env.local", "utf8");
const key = env.match(/COINGECKO_API_KEY=(.*)/)?.[1].trim() ?? "";
const H = { "x-cg-pro-api-key": key };
const B = "https://pro-api.coingecko.com/api/v3";

const tr = await (await fetch(`${B}/onchain/networks/solana/trending_pools`, { headers: H })).json();
const pool = tr.data[0].attributes;
const o = await (await fetch(`${B}/onchain/networks/solana/pools/${pool.address}/ohlcv/hour?limit=1000`, { headers: H })).json();
const candles = (o.data.attributes.ohlcv_list as Candle[]).slice().reverse();
console.log(pool.name, candles.length, "bars");
for (const t of TEMPLATES) {
  const s: Strategy = { v: 1, name: t.title, template: t.id, pool: pool.address, tf: "1h", feePct: 0.5, params: defaultParams(t.id) };
  const code = encodeStrategy(s);
  const back = decodeStrategy(code, s.name);
  if (JSON.stringify(back) !== JSON.stringify(s)) throw new Error("codec roundtrip failed for " + t.id);
  const r = backtest(back, candles);
  console.log(t.id.padEnd(9), "code", code.length, "ret", r.returnPct.toFixed(1), "hold", r.holdPct.toFixed(1), "mdd", r.maxDrawdownPct.toFixed(1), "trades", r.trades.length, "win", r.winRatePct?.toFixed(0));
  const half = backtest(back, candles, candles[Math.floor(candles.length / 2)][0]);
  console.log("          from mid: ret", half.returnPct.toFixed(1), "bars", half.bars);
}
