import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getStrategy, listRuns } from "@/lib/solana/registry";
import { explorerAddress } from "@/lib/solana/config";
import { simulate } from "@/lib/simulate";
import { templateById } from "@/lib/strategy/templates";
import { PriceChart } from "@/components/PriceChart";
import { fmtPrice, fmtUsd } from "@/components/Stats";
import { StatCard } from "@/components/StatCard";
import { RevealButton } from "@/components/RevealButton";
import { TradeList } from "@/components/TradeList";
import { RunButton } from "@/components/RunButton";
import { CoinGeckoAttribution } from "@/components/CoinGeckoAttribution";

export default function StrategyPage(props: PageProps<"/s/[address]">) {
  return (
    <Suspense fallback={<p className="opacity-60">Reading the strategy NFT from Solana…</p>}>
      <Strategy params={props.params} />
    </Suspense>
  );
}

async function Strategy({ params }: { params: PageProps<"/s/[address]">["params"] }) {
  const { address } = await params;
  const asset = await getStrategy(address);
  if (!asset) notFound();
  const s = asset.strategy;
  const t = templateById(s.template)!;
  const [sim, runs] = await Promise.all([simulate(s).catch(() => null), listRuns().catch(() => [])]);
  const myRuns = runs.filter((r) => r.strategyAddress === address);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-sm opacity-60">
            {t.emoji} {t.title}
            {asset.private && <span className="ml-2 rounded bg-violet-500/20 px-2 py-0.5 text-xs text-violet-200">🔒 private</span>}
          </div>
          <h1 className="text-3xl font-bold">{s.name}</h1>
          <div className="text-sm opacity-70">
            {sim ? `${sim.pool.name} on ${sim.pool.dex}` : s.pool} · {s.tf} candles{asset.private ? "" : ` · fee ${s.feePct}%`}
          </div>
          <a href={explorerAddress(address)} target="_blank" rel="noopener noreferrer" className="text-xs underline opacity-60">
            NFT {address.slice(0, 6)}…{address.slice(-6)} on Solana Explorer (devnet)
          </a>
        </div>
        <RunButton strategy={address} name={s.name} />
      </div>

      {asset.private ? (
        <div className="card space-y-2">
          <div className="text-sm font-semibold">🔒 Private rules</div>
          <p className="text-sm opacity-80">
            {t.summary} The parameters are sealed. The NFT carries a sha256 commitment to them, fixed at mint, so the
            backtest and every run below are a track record of rules that cannot be swapped later.
          </p>
          <div className="break-all font-mono text-xs opacity-60">commitment: {asset.commit}</div>
          <RevealButton address={address} owner={asset.owner} />
        </div>
      ) : (
        <div className="card">
          <div className="mb-2 text-sm font-semibold">Rules (stored on-chain in the NFT)</div>
          <p className="mb-2 text-sm opacity-80">{t.summary}</p>
          <div className="flex flex-wrap gap-2 text-xs">
            {t.params.map((p) => (
              <span key={p.key} className="rounded bg-white/5 px-2 py-1">
                {p.label}: <b className="font-mono">{s.params[p.key]}</b>
              </span>
            ))}
          </div>
        </div>
      )}

      {sim ? (
        <>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-xl font-semibold">Backtest</h2>
            <span className="text-sm opacity-70">
              {new Date(sim.result.from * 1000).toLocaleDateString()} – {new Date(sim.result.to * 1000).toLocaleDateString()} · price{" "}
              {fmtPrice(sim.pool.priceUsd)} · liquidity {fmtUsd(sim.pool.liquidityUsd)}
            </span>
          </div>
          <StatCard r={sim.result} label="Backtest on CoinGecko candles" />
          <div className="card">
            <PriceChart candles={sim.candles} trades={sim.result.trades} equity={sim.result.equity} />
            <div className="mt-2 text-right">
              <CoinGeckoAttribution />
            </div>
          </div>
          <TradeList trades={sim.result.trades} />
        </>
      ) : (
        <p className="text-rose-400">CoinGecko has no candles for this pool right now.</p>
      )}

      <div className="card space-y-2">
        <div className="text-sm font-semibold">Runs ({myRuns.length})</div>
        {myRuns.length ? (
          <ul className="space-y-1 text-sm">
            {myRuns.map((r) => (
              <li key={r.address}>
                <Link href={`/r/${r.address}`} className="font-mono underline">
                  {r.address.slice(0, 8)}…
                </Link>{" "}
                <span className="opacity-60">by {r.owner.slice(0, 4)}…{r.owner.slice(-4)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm opacity-60">Nobody runs this slime yet.</p>
        )}
      </div>
    </div>
  );
}
