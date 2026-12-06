import { PublicKey } from "@solana/web3.js";
import { listLicenses, listRuns, listStrategies, mintTime, type LicenseAsset, type StrategyAsset } from "@/lib/solana/registry";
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

let licenses: LicenseAsset[] = [];
const soldOf = (s: StrategyAsset) => licenses.filter((l) => l.strategyAddress === s.address).length;

const card = (s: StrategyAsset, license: LicenseAsset | null = null) => ({
  address: s.address,
  name: s.strategy.name,
  template: s.strategy.template,
  tf: s.strategy.tf,
  private: s.private,
  creator: s.creator,
  owner: s.owner,
  priceSol: s.listing?.priceSol ?? null,
  supply: s.listing?.supply ?? null,
  sold: soldOf(s),
  sale: s.sale?.priceSol ?? null,
  /** Set on a Purchased row for a licence this wallet holds. */
  license: license ? { address: license.address, name: license.name, sale: license.sale?.priceSol ?? null } : null,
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
    [strategies, runs, licenses] = await Promise.all([listStrategies(), listRuns(), listLicenses()]);
  } catch {
    return Response.json({ error: "Could not reach Solana devnet" }, { status: 502 });
  }
  const byAddr = new Map(strategies.map((s) => [s.address, s]));

  const created = strategies.filter((s) => s.creator === wallet).slice(0, MAX);
  // Purchased: licences this wallet holds, plus original strategy NFTs by other creators that it holds now.
  const licensed = licenses
    .filter((l) => l.owner === wallet && byAddr.has(l.strategyAddress))
    .map((l) => ({ s: byAddr.get(l.strategyAddress)!, license: l as LicenseAsset | null }));
  const originals = strategies.filter((s) => s.owner === wallet && s.creator !== wallet).map((s) => ({ s, license: null }));
  const owned = [...licensed, ...originals].slice(0, MAX);
  const myRuns = runs.filter((r) => r.owner === wallet).slice(0, MAX);

  const [createdOut, ownedOut, runsOut] = await Promise.all([
    Promise.all(created.map(async (s) => ({ ...card(s), ...(await metrics(s)) }))),
    Promise.all(owned.map(async ({ s, license }) => ({ ...card(s, license), ...(await metrics(s)) }))),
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
