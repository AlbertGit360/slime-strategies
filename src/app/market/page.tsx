import type { Metadata } from "next";
import { Suspense } from "react";
import { getCatalog } from "@/lib/catalog";
import { CoinGeckoAttribution } from "@/components/CoinGeckoAttribution";
import { MarketTable } from "./MarketTable";

export const metadata: Metadata = { title: "Marketplace · Slime Strategies" };

export default function MarketPage() {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Marketplace</h1>
          <p className="max-w-2xl text-sm text-zinc-400">
            Trading strategies as Solana NFTs, each with a backtest on CoinGecko onchain data. Filter by token, APR, win rate and
            drawdown. Buying a licence is one transaction: you pay the holder of the strategy and a licence NFT is minted to your
            wallet, with no escrow program in between. Licences and originals can be resold here, with 5% to the author.
          </p>
        </div>
        <CoinGeckoAttribution />
      </div>
      <Suspense
        fallback={<p className="text-zinc-500">Reading strategies from Solana devnet and backtesting on CoinGecko data…</p>}
      >
        <Catalog />
      </Suspense>
    </div>
  );
}

async function Catalog() {
  let rows;
  try {
    rows = await getCatalog();
  } catch {
    return <p className="text-rose-400">Could not reach Solana devnet. Try again in a moment.</p>;
  }
  return <MarketTable rows={rows} />;
}
