import { decodeStrategy } from "@/lib/strategy/codec";
import { simulate } from "@/lib/simulate";

// GET /api/backtest?code=<strategy code>[&from=<unix seconds>]
// Runs the strategy on CoinGecko candles on the server, so the API key never leaves it.
export async function GET(req: Request) {
  const url = new URL(req.url);
  let s;
  try {
    s = decodeStrategy(url.searchParams.get("code") ?? "");
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
  const from = Number(url.searchParams.get("from") ?? 0) || 0;
  try {
    return Response.json(await simulate(s, from));
  } catch (e) {
    const status = (e as { status?: number }).status === 404 ? 404 : 502;
    return Response.json({ error: status === 404 ? "Pool not found on CoinGecko" : "CoinGecko request failed" }, { status });
  }
}
