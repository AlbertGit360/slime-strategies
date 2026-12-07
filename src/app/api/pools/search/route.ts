import { CoinGeckoError } from "@/lib/coingecko";
import { searchPools } from "@/lib/pools";

// GET /api/pools/search?q=<ticker, token name or token address> -> active Solana pools for it.
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 64);
  if (q.length < 2) return Response.json({ pools: [] });
  try {
    return Response.json({ pools: await searchPools(q) });
  } catch (e) {
    const status = e instanceof CoinGeckoError ? e.status : 0;
    return Response.json({ error: "CoinGecko search failed", coingeckoStatus: status }, { status: 502 });
  }
}
