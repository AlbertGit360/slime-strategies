import "server-only";
import { cacheLife } from "next/cache";
import { cg } from "./coingecko";
import type { Candle, Timeframe } from "./strategy/types";

export interface PoolInfo {
  address: string;
  name: string;
  dex: string;
  baseSymbol: string;
  baseAddress: string;
  baseImage: string | null;
  priceUsd: number;
  change24h: number | null;
  volume24h: number;
  liquidityUsd: number;
  fdvUsd: number | null;
  createdAt: string | null;
}

interface JsonApiPool {
  attributes: Record<string, unknown> & {
    address: string;
    name: string;
    price_change_percentage?: Record<string, string>;
    volume_usd?: Record<string, string>;
  };
  relationships?: Record<string, { data?: { id: string } }>;
}
interface JsonApiIncluded {
  id: string;
  type: string;
  attributes: Record<string, unknown>;
}

const num = (v: unknown) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

function toPool(p: JsonApiPool, included: JsonApiIncluded[] = []): PoolInfo {
  const a = p.attributes;
  const find = (rel: string) => included.find((x) => x.id === p.relationships?.[rel]?.data?.id)?.attributes ?? {};
  const base = find("base_token");
  const dex = find("dex");
  return {
    address: a.address,
    name: a.name,
    dex: String(dex.name ?? p.relationships?.dex?.data?.id ?? ""),
    baseSymbol: String(base.symbol ?? a.name.split(" / ")[0]),
    baseAddress: String(base.address ?? p.relationships?.base_token?.data?.id?.replace(/^solana_/, "") ?? ""),
    baseImage: typeof base.image_url === "string" && base.image_url.startsWith("https://") ? base.image_url : null,
    priceUsd: num(a.base_token_price_usd) ?? 0,
    change24h: num(a.price_change_percentage?.h24),
    volume24h: num(a.volume_usd?.h24) ?? 0,
    liquidityUsd: num(a.reserve_in_usd) ?? 0,
    fdvUsd: num(a.fdv_usd),
    createdAt: typeof a.pool_created_at === "string" ? a.pool_created_at : null,
  };
}

type PoolList = { data: JsonApiPool[]; included?: JsonApiIncluded[] };
const INCLUDE = "base_token,quote_token,dex";

/** One pool per pair name (the deepest one), so the list has no near-duplicates. */
function dedupe(pools: PoolInfo[]): PoolInfo[] {
  const best = new Map<string, PoolInfo>();
  for (const p of pools) {
    const k = p.name.toUpperCase();
    const cur = best.get(k);
    if (!cur || p.liquidityUsd > cur.liquidityUsd) best.set(k, p);
  }
  return [...best.values()];
}

/** Major Solana pools: the deepest, most traded markets (SOL/USDC, SOL/USDT, JUP, BONK, ...). */
export async function majorPools(): Promise<PoolInfo[]> {
  "use cache";
  cacheLife("minutes");
  const pages = await Promise.all(
    [1, 2].map((page) =>
      cg<PoolList>("/onchain/networks/solana/pools", { include: INCLUDE, sort: "h24_volume_usd_desc", page }).catch(
        () => null,
      ),
    ),
  );
  const all = pages.flatMap((r) => (r ? r.data.map((p) => toPool(p, r.included)) : []));
  return dedupe(all.filter((p) => p.liquidityUsd >= 1_000_000 && p.volume24h >= 1_000_000))
    .sort((a, b) => b.liquidityUsd - a.liquidityUsd)
    .slice(0, 20);
}

/** Trending Solana pools: the long tail people are trading right now, without the thinnest ones. */
export async function trendingPools(): Promise<PoolInfo[]> {
  "use cache";
  cacheLife("minutes");
  const r = await cg<PoolList>("/onchain/networks/solana/trending_pools", { include: INCLUDE, duration: "24h" });
  return dedupe(r.data.map((p) => toPool(p, r.included)))
    .filter((p) => p.liquidityUsd >= 150_000 && p.volume24h >= 250_000)
    .sort((a, b) => b.volume24h - a.volume24h);
}

/** Pools below this liquidity are left out of search results: too thin to backtest meaningfully. */
export const MIN_SEARCH_LIQUIDITY = 10_000;

/**
 * Solana pools for a ticker, token name or token/pool address (CoinGecko onchain search).
 * Pools whose base token is exactly the ticker come first (the backtest prices the base token),
 * then by liquidity. Dust pools are dropped.
 */
export async function searchPools(query: string): Promise<PoolInfo[]> {
  "use cache";
  cacheLife("minutes");
  const r = await cg<PoolList>("/onchain/search/pools", { query, network: "solana", include: INCLUDE });
  const q = query.trim().toUpperCase();
  const rank = (p: PoolInfo) =>
    p.baseSymbol.toUpperCase() === q || p.baseAddress === query.trim()
      ? 0
      : p.name.toUpperCase().split(" / ").includes(q)
        ? 1
        : 2;
  return r.data
    .map((p) => toPool(p, r.included))
    .filter((p) => p.liquidityUsd >= MIN_SEARCH_LIQUIDITY)
    .sort((a, b) => rank(a) - rank(b) || b.liquidityUsd - a.liquidityUsd)
    .slice(0, 12);
}

export async function poolInfo(address: string): Promise<PoolInfo> {
  "use cache";
  cacheLife("minutes");
  const r = await cg<{ data: JsonApiPool; included?: JsonApiIncluded[] }>(`/onchain/networks/solana/pools/${address}`, {
    include: "base_token,quote_token,dex",
  });
  return toPool(r.data, r.included);
}

const TF_QUERY: Record<Timeframe, { tf: string; aggregate: number }> = {
  "15m": { tf: "minute", aggregate: 15 },
  "1h": { tf: "hour", aggregate: 1 },
  "4h": { tf: "hour", aggregate: 4 },
  "1d": { tf: "day", aggregate: 1 },
};

/** Most candles one backtest may load: 9 API calls of 1000. */
export const MAX_CANDLES = 9000;

/**
 * USD-priced candles of the pool's base token, oldest first. Without `since`: the latest 1000.
 * With `since` (unix seconds): pages back with before_timestamp until `since`, the pool's first
 * candle or MAX_CANDLES, whichever comes first.
 */
export async function poolCandles(address: string, tf: Timeframe, since?: number): Promise<Candle[]> {
  "use cache";
  cacheLife("minutes");
  const q = TF_QUERY[tf];
  const all: Candle[] = [];
  let before: number | undefined;
  for (let page = 0; page < MAX_CANDLES / 1000; page++) {
    const r = await cg<{ data?: { attributes?: { ohlcv_list?: Candle[] } } }>(
      `/onchain/networks/solana/pools/${address}/ohlcv/${q.tf}`,
      {
        aggregate: q.aggregate,
        limit: 1000,
        currency: "usd",
        token: "base",
        before_timestamp: before,
      },
    );
    const list = (r.data?.attributes?.ohlcv_list ?? []).filter(
      (c) => Array.isArray(c) && c.length >= 5 && c.every((x) => Number.isFinite(x)),
    );
    all.push(...list);
    if (since === undefined || list.length < 1000) break;
    const oldest = Math.min(...list.map((c) => c[0]));
    if (oldest <= since) break;
    before = oldest;
  }
  const seen = new Set<number>();
  return all
    .filter((c) => (seen.has(c[0]) ? false : (seen.add(c[0]), true)))
    .filter((c) => since === undefined || c[0] >= since)
    .sort((a, b) => a[0] - b[0]);
}
