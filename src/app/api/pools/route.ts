import { majorPools } from "@/lib/pools";

// GET /api/pools -> major Solana pools (the same list as the top of the Create page picker).
export async function GET() {
  try {
    return Response.json({ major: await majorPools() });
  } catch {
    return Response.json({ error: "CoinGecko request failed" }, { status: 502 });
  }
}
