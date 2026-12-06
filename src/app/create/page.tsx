import { Suspense } from "react";
import { majorPools, trendingPools } from "@/lib/pools";
import { marketAuthority } from "@/lib/market/authority";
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
      <Suspense fallback={<p className="text-zinc-500">Loading Solana pools from CoinGecko…</p>}>
        <BuilderWithPools />
      </Suspense>
    </div>
  );
}

async function BuilderWithPools() {
  const [major, trending] = await Promise.all([majorPools().catch(() => []), trendingPools().catch(() => [])]);
  const seen = new Set(major.map((p) => p.address));
  return <Builder major={major} trending={trending.filter((p) => !seen.has(p.address))} marketAuthority={marketAuthority()} />;
}
