import "server-only";
import { listLicenses, listRuns, listStrategies } from "./solana/registry";
import { simulate } from "./simulate";
import { scoreOf } from "./strategy/score";
import type { TemplateId, Timeframe } from "./strategy/types";

// Everything the marketplace lists, with backtest metrics. Private rules are never included.
export interface CatalogRow {
  address: string;
  name: string;
  template: TemplateId;
  tf: Timeframe;
  days: number | null;
  private: boolean;
  creator: string;
  owner: string;
  priceSol: number | null;
  kind: "license" | "nft" | null;
  supply: number | null;
  sold: number;
  licensees: string[];
  market: string;
  token: string;
  runs: number;
  m: {
    returnPct: number;
    aprPct: number | null;
    winRatePct: number | null;
    maxDrawdownPct: number;
    vsHoldPct: number;
    closedTrades: number;
    points: number;
    ranked: boolean;
  } | null;
}

export async function getCatalog(limit = 60): Promise<CatalogRow[]> {
  const [strategies, runs, licenses] = await Promise.all([listStrategies(), listRuns(), listLicenses().catch(() => [])]);
  // Listed first so a long gallery never pushes strategies for sale out of the limit.
  const ordered = [...strategies].sort((a, b) => Number(!!b.listing) - Number(!!a.listing)).slice(0, limit);
  return Promise.all(
    ordered.map(async (s): Promise<CatalogRow> => {
      const base = {
        address: s.address,
        name: s.strategy.name,
        template: s.strategy.template,
        tf: s.strategy.tf,
        days: s.strategy.days ?? null,
        private: s.private,
        creator: s.creator,
        owner: s.owner,
        priceSol: s.listing?.priceSol ?? null,
        kind: s.listing?.kind ?? null,
        supply: s.listing?.supply ?? null,
        licensees: licenses.filter((l) => l.strategyAddress === s.address).map((l) => l.owner),
        sold: licenses.filter((l) => l.strategyAddress === s.address).length,
        runs: runs.filter((r) => r.strategyAddress === s.address).length,
      };
      try {
        const sim = await simulate(s.strategy);
        const sc = scoreOf(sim.result);
        const r = sim.result;
        return {
          ...base,
          market: `${sim.pool.name} on ${sim.pool.dex}`,
          token: sim.pool.name,
          m: {
            returnPct: r.returnPct,
            aprPct: sc.aprPct,
            winRatePct: r.winRatePct,
            maxDrawdownPct: r.maxDrawdownPct,
            vsHoldPct: sc.vsHoldPct,
            closedTrades: r.closedTrades,
            points: sc.points,
            ranked: sc.ranked,
          },
        };
      } catch {
        return { ...base, market: s.strategy.pool, token: s.strategy.pool, m: null };
      }
    }),
  );
}
