import { cg } from "@/lib/coingecko";
import { CoinGeckoAttribution } from "@/components/CoinGeckoAttribution";

async function solPrice(): Promise<number | null> {
  try {
    const r = await cg<{ solana?: { usd?: number } }>("/simple/price", { ids: "solana", vs_currencies: "usd" });
    return r.solana?.usd ?? null;
  } catch {
    return null;
  }
}

export default async function Home() {
  const price = await solPrice();
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-3xl font-semibold">Slime Strategies</h1>
      <p className="max-w-xl opacity-80">Trading-bot strategies published as Solana NFTs: mint a strategy, backtest it and run it in paper mode on live CoinGecko prices.</p>
      <p className="font-mono">SOL: {price === null ? "no data (set COINGECKO_API_KEY)" : `$${price}`}</p>
      <CoinGeckoAttribution />
    </main>
  );
}
