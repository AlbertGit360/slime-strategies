import { PublicKey } from "@solana/web3.js";
import { listRuns, listStrategies, mintTime, type StrategyAsset } from "@/lib/solana/registry";
import { simulate } from "@/lib/simulate";
import { scoreOf } from "@/lib/strategy/score";

// GET /api/me?wallet=<address> -> the wallet's strategies (created / owned) and runs, with metrics.
// Everything is read from Solana devnet and CoinGecko on the server. Private rules are never returned.

interface Metrics {
  returnPct: number;
  aprPct: number | null;
  winRatePct: number | null;
  maxDrawdownPct: number;
  closedTrades: number;
}

const MAX = 20;

async function metrics(s: StrategyAsset, from = 0): Promise<{ market: string; m: Metrics | null }> {
  try {
    const sim = await simulate(s.strategy, from);
    const r = sim.result;
    return {
      market: `${sim.pool.name} on ${sim.pool.dex}`,
      m: r.bars
        ? {
            returnPct: r.returnPct,
            aprPct: scoreOf(r).aprPct,
            winRatePct: r.winRatePct,
            maxDrawdownPct: r.maxDrawdownPct,
            closedTrades: r.closedTrades,
          }
        : null,
    };
  } catch {
    return { market: s.strategy.pool, m: null };
  }
}

const card = (s: StrategyAsset) => ({
  address: s.address,
  name: s.strategy.name,
  template: s.strategy.template,
  tf: s.strategy.tf,
  private: s.private,
  creator: s.creator,
  owner: s.owner,
  priceSol: s.listing?.priceSol ?? null,
});

export async function GET(req: Request) {
  let wallet: string;
  try {
    wallet = new PublicKey(new URL(req.url).searchParams.get("wallet") ?? "").toBase58();
  } catch {
    return Response.json({ error: "bad wallet address" }, { status: 400 });
  }
  let strategies: StrategyAsset[], runs;
  try {
    [strategies, runs] = await Promise.all([listStrategies(), listRuns()]);
  } catch {
    return Response.json({ error: "Could not reach Solana devnet" }, { status: 502 });
  }
  const byAddr = new Map(strategies.map((s) => [s.address, s]));

  const created = strategies.filter((s) => s.creator === wallet).slice(0, MAX);
  // Purchased: strategies by other creators that this wallet holds now.
  const owned = strategies.filter((s) => s.owner === wallet && s.creator !== wallet).slice(0, MAX);
  const myRuns = runs.filter((r) => r.owner === wallet).slice(0, MAX);

  const [createdOut, ownedOut, runsOut] = await Promise.all([
    Promise.all(created.map(async (s) => ({ ...card(s), ...(await metrics(s)) }))),
    Promise.all(owned.map(async (s) => ({ ...card(s), ...(await metrics(s)) }))),
    Promise.all(
      myRuns.map(async (r) => {
        const s = byAddr.get(r.strategyAddress);
        const start = await mintTime(r.address).catch(() => null);
        const res = s && start ? await metrics(s, start.time) : null;
        return {
          address: r.address,
          start: start?.time ?? null,
          strategy: s ? card(s) : null,
          strategyAddress: r.strategyAddress,
          mine: s?.creator === wallet,
          market: res?.market ?? null,
          m: res?.m ?? null,
        };
      }),
    ),
  ]);
  return Response.json({
    wallet,
    created: createdOut,
    owned: ownedOut,
    runs: runsOut,
  });
}
