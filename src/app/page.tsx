import Link from "next/link";
import { Suspense } from "react";
import { listRuns, listStrategies } from "@/lib/solana/registry";
import { simulate } from "@/lib/simulate";
import { templateById } from "@/lib/strategy/templates";
import { CoinGeckoAttribution } from "@/components/CoinGeckoAttribution";
import { MiniStats } from "@/components/StatCard";
import { scoreOf } from "@/lib/strategy/score";

export default function Home() {
  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h1 className="text-4xl font-bold">Trading strategies you can own, share and run.</h1>
        <p className="max-w-2xl opacity-80">
          Each slime is a trading-bot strategy for a long-tail Solana token, published as a Metaplex Core NFT. Its rules
          live on-chain, it is backtested on CoinGecko onchain candles, and anyone can mint a run of it to paper-trade
          from that moment on.
        </p>
        <div className="flex gap-3">
          <Link href="/create" className="btn">
            Create a strategy
          </Link>
          <a href="#gallery" className="btn-ghost">
            Browse strategies
          </a>
        </div>
      </section>
      <section id="gallery" className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-2xl font-semibold">Leaderboard</h2>
          <CoinGeckoAttribution />
        </div>
        <Suspense fallback={<p className="opacity-60">Reading strategies from Solana devnet…</p>}>
          <Gallery />
        </Suspense>
      </section>
    </div>
  );
}

async function Gallery() {
  let strategies, runs;
  try {
    [strategies, runs] = await Promise.all([listStrategies(), listRuns()]);
  } catch {
    return <p className="text-rose-400">Could not reach Solana devnet. Try again in a moment.</p>;
  }
  if (!strategies.length)
    return (
      <p className="opacity-70">
        No strategies yet. <Link href="/create" className="underline">Publish the first one.</Link>
      </p>
    );
  const rows = await Promise.all(
    strategies.slice(0, 30).map(async (s) => {
      try {
        const sim = await simulate(s.strategy);
        return { s, sim };
      } catch {
        return { s, sim: null };
      }
    }),
  );
  // Leaderboard: by slime score (win rate, PnL, edge over holding, drawdown); eggs and no-data last.
  const pts = (x: (typeof rows)[number]) => (x.sim ? scoreOf(x.sim.result).points : -2e9);
  rows.sort((a, b) => pts(b) - pts(a) || (b.sim?.result.returnPct ?? 0) - (a.sim?.result.returnPct ?? 0));
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {rows.map(({ s, sim }) => {
        const t = templateById(s.strategy.template)!;
        const r = sim?.result;
        const nRuns = runs.filter((x) => x.strategyAddress === s.address).length;
        return (
          <Link key={s.address} href={`/s/${s.address}`} className="card block space-y-2 hover:border-violet-400/60">
            <div className="flex items-center gap-2">
              <span className="text-2xl">{t.emoji}</span>
              <div className="min-w-0">
                <div className="truncate font-semibold">
                  {s.private && <span title="Private rules">🔒 </span>}
                  {s.strategy.name || t.title}
                </div>
                <div className="truncate text-xs opacity-60">
                  {t.title} · {sim?.pool.name ?? s.strategy.pool.slice(0, 8) + "…"} · {s.strategy.tf}
                </div>
              </div>
            </div>
            {r ? (
              <MiniStats r={r} />
            ) : (
              <div className="text-sm opacity-60">No CoinGecko data for this pool</div>
            )}
            <div className="text-xs opacity-60">
              {nRuns} run{nRuns === 1 ? "" : "s"} · backtest {r ? `vs hold ${r.holdPct >= 0 ? "+" : ""}${r.holdPct.toFixed(1)}%` : ""}
            </div>
          </Link>
        );
      })}
    </div>
  );
}
