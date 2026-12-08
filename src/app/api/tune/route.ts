import { isPoolAddress } from "@/lib/strategy/codec";
import { PERIODS } from "@/lib/strategy/types";
import { tune } from "@/lib/tune";
import { hasProPass } from "@/lib/solana/registry";
import { freeCookie, freeUsed, proWallet } from "@/lib/market/gate";
import { FREE_RESULTS, FREE_SEARCHES_PER_DAY } from "@/lib/market/config";

// GET /api/tune?pool=<address>&fee=<pct>&days=<period> -> best settings per strategy type and timeframe.
// Runs on the server on CoinGecko candles, so the API key never leaves it.
// Pro sessions get every result; free browsers get FREE_SEARCHES_PER_DAY searches and the top FREE_RESULTS.
export async function GET(req: Request) {
  const url = new URL(req.url);
  const pool = url.searchParams.get("pool") ?? "";
  const fee = Number(url.searchParams.get("fee") ?? 0.5);
  const days = Number(url.searchParams.get("days") ?? 0) || undefined;
  if (!isPoolAddress(pool)) return Response.json({ error: "bad pool address" }, { status: 400 });
  if (!Number.isFinite(fee) || fee < 0 || fee > 10) return Response.json({ error: "bad fee" }, { status: 400 });
  if (days && !(PERIODS as readonly number[]).includes(days)) return Response.json({ error: "bad period" }, { status: 400 });

  // Pro only for the wallet the session was signed with, and only while it is the connected one.
  const wallet = proWallet(req);
  const connected = url.searchParams.get("wallet");
  const pro = wallet && wallet === connected ? await hasProPass(wallet).catch(() => false) : false;
  const used = freeUsed(req);
  if (!pro && used >= FREE_SEARCHES_PER_DAY)
    return Response.json(
      { error: `Free plan: ${FREE_SEARCHES_PER_DAY} search per day. Get a Pro Pass for unlimited searches.`, limit: true },
      { status: 429 },
    );
  try {
    const r = await tune(pool, fee, days);
    const body = pro
      ? { ...r, pro, hidden: 0 }
      : { ...r, pro, results: r.results.slice(0, FREE_RESULTS), hidden: Math.max(0, r.results.length - FREE_RESULTS) };
    return Response.json(body, pro ? undefined : { headers: { "set-cookie": freeCookie(used + 1) } });
  } catch (e) {
    const status = (e as { status?: number }).status === 404 ? 404 : 502;
    return Response.json({ error: status === 404 ? "Pool not found on CoinGecko" : "CoinGecko request failed" }, { status });
  }
}
