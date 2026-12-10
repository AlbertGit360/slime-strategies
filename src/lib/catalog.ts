import "server-only";
import { HIDDEN_STRATEGIES } from "./solana/config";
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
  supply: number | null;
  /** Cheapest licence on resale, and the original's resale price. */
  resaleFloor: number | null;
  originalSale: number | null;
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
  const [all, runs, licenses] = await Promise.all([listStrategies(), listRuns(), listLicenses().catch(() => [])]);
  const strategies = all.filter((s) => !HIDDEN_STRATEGIES.has(s.address));
  // Listed first so a long gallery never pushes strategies for sale out of the limit.
  const onResale = new Set(licenses.filter((l) => l.sale).map((l) => l.strategyAddress));
  const forSale = (s: (typeof strategies)[number]) => !!s.listing || !!s.sale || onResale.has(s.address);
  const ordered = [...strategies].sort((a, b) => Number(forSale(b)) - Number(forSale(a))).slice(0, limit);
  return Promise.all(
    ordered.map(async (s): Promise<CatalogRow> => {
      const ofThis = licenses.filter((l) => l.strategyAddress === s.address);
      const floor = ofThis.flatMap((l) => (l.sale ? [l.sale.priceSol] : []));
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
        supply: s.listing?.supply ?? null,
        licensees: ofThis.map((l) => l.owner),
        sold: ofThis.length,
        resaleFloor: floor.length ? Math.min(...floor) : null,
        originalSale: s.sale?.priceSol ?? null,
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
