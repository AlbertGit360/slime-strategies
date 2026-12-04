import { CoinGeckoError } from "@/lib/coingecko";
import { isPoolAddress } from "@/lib/strategy/codec";
import { poolInfo } from "@/lib/pools";

// GET /api/pool?address=<Solana pool address> — pool summary from CoinGecko onchain data.
export async function GET(req: Request) {
  const address = new URL(req.url).searchParams.get("address") ?? "";
  if (!isPoolAddress(address)) return Response.json({ error: "Not a Solana address" }, { status: 400 });
  try {
    return Response.json(await poolInfo(address));
  } catch (e) {
    // Pass on CoinGecko's HTTP status (never the key) so a misconfigured deploy is easy to spot.
    const status = e instanceof CoinGeckoError ? e.status : 0;
    return Response.json({ error: "Pool not found on CoinGecko", coingeckoStatus: status }, { status: 404 });
  }
}
