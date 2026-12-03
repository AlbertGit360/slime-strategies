import { isPoolAddress } from "@/lib/strategy/codec";
import { poolInfo } from "@/lib/pools";

// GET /api/pool?address=<Solana pool address> — pool summary from CoinGecko onchain data.
export async function GET(req: Request) {
  const address = new URL(req.url).searchParams.get("address") ?? "";
  if (!isPoolAddress(address)) return Response.json({ error: "Not a Solana address" }, { status: 400 });
  try {
    return Response.json(await poolInfo(address));
  } catch {
    return Response.json({ error: "Pool not found on CoinGecko" }, { status: 404 });
  }
}
