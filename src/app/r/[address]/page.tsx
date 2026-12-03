import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { getRun, getStrategy, mintTime } from "@/lib/solana/registry";
import { explorerAddress, explorerTx } from "@/lib/solana/config";
import { simulate } from "@/lib/simulate";
import { templateById } from "@/lib/strategy/templates";
import { PriceChart } from "@/components/PriceChart";
import { Stats } from "@/components/Stats";
import { TradeList } from "@/components/TradeList";
import { CoinGeckoAttribution } from "@/components/CoinGeckoAttribution";

export default function RunPage(props: PageProps<"/r/[address]">) {
  return (
    <Suspense fallback={<p className="opacity-60">Reading the run NFT from Solana…</p>}>
      <Run params={props.params} />
    </Suspense>
  );
}

async function Run({ params }: { params: PageProps<"/r/[address]">["params"] }) {
  const { address } = await params;
  const run = await getRun(address);
  if (!run) notFound();
  const strat = await getStrategy(run.strategyAddress);
  if (!strat) notFound();
  const t = templateById(strat.strategy.template)!;
  const start = await mintTime(address).catch(() => null);

  if (!start)
    return <p className="opacity-70">This run was just minted. Its start time appears once the transaction is confirmed; refresh in a few seconds.</p>;

  const sim = await simulate(strat.strategy, start.time).catch(() => null);
  const live = sim && sim.result.bars > 0;

  return (
    <div className="space-y-6">
      <div>
        <div className="text-sm opacity-60">Paper-trading run</div>
        <h1 className="text-3xl font-bold">
          {t.emoji} {strat.strategy.name}
        </h1>
        <div className="space-x-3 text-sm opacity-70">
          <span>Started {new Date(start.time * 1000).toLocaleString()} (block time of the mint)</span>
          <a className="underline" href={explorerTx(start.signature)} target="_blank" rel="noopener noreferrer">
            mint tx
          </a>
          <a className="underline" href={explorerAddress(address)} target="_blank" rel="noopener noreferrer">
            run NFT
          </a>
          <Link className="underline" href={`/s/${strat.address}`}>
            strategy
          </Link>
        </div>
        <div className="text-sm opacity-70">Owner {run.owner}</div>
      </div>

      {!sim ? (
        <p className="text-rose-400">CoinGecko has no candles for this pool right now.</p>
      ) : !live ? (
        <p className="opacity-70">
          Waiting for the first closed {strat.strategy.tf} candle after the start. The run trades from the next candle on.
        </p>
      ) : (
        <>
          <Stats r={sim.result} />
          <div className="card">
            <PriceChart candles={sim.candles} trades={sim.result.trades} equity={sim.result.equity} startTime={start.time} />
            <div className="mt-2 flex justify-between text-xs opacity-60">
              <span>Equity of $1,000 of paper capital since the start. Updated from live CoinGecko candles.</span>
              <CoinGeckoAttribution />
            </div>
          </div>
          <TradeList trades={sim.result.trades} />
        </>
      )}
    </div>
  );
}
