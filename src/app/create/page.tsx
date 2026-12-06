import { Suspense } from "react";
import { trendingPools } from "@/lib/pools";
import { Builder } from "./Builder";

export default function CreatePage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Create a strategy</h1>
        <p className="text-sm text-zinc-400">
          Pick a Solana pool, choose a strategy type and tune its rules. Backtest on CoinGecko candles, then publish it as an NFT.
        </p>
      </div>
      <Suspense fallback={<p className="text-zinc-500">Loading trending Solana pools from CoinGecko…</p>}>
        <BuilderWithPools />
      </Suspense>
    </div>
  );
}

async function BuilderWithPools() {
  const pools = await trendingPools().catch(() => []);
  return <Builder pools={pools} />;
}
