import { isPoolAddress } from "@/lib/strategy/codec";
import { tune } from "@/lib/tune";

// GET /api/tune?pool=<address>&fee=<pct> -> best settings per strategy type and timeframe.
// Runs on the server on CoinGecko candles, so the API key never leaves it.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const pool = url.searchParams.get("pool") ?? "";
  const fee = Number(url.searchParams.get("fee") ?? 0.5);
  if (!isPoolAddress(pool)) return Response.json({ error: "bad pool address" }, { status: 400 });
  if (!Number.isFinite(fee) || fee < 0 || fee > 10) return Response.json({ error: "bad fee" }, { status: 400 });
  try {
    return Response.json(await tune(pool, fee));
  } catch (e) {
    const status = (e as { status?: number }).status === 404 ? 404 : 502;
    return Response.json({ error: status === 404 ? "Pool not found on CoinGecko" : "CoinGecko request failed" }, { status });
  }
}
