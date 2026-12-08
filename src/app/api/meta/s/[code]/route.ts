import { decodeStrategy } from "@/lib/strategy/codec";
import { templateById } from "@/lib/strategy/templates";
import { describeStrategy } from "@/lib/strategy/describe";

// NFT metadata (Metaplex JSON standard) for a strategy. The rules come from the URI itself.
export async function GET(req: Request, ctx: RouteContext<"/api/meta/s/[code]">) {
  const { code } = await ctx.params;
  const origin = new URL(req.url).origin;
  let s;
  try {
    s = decodeStrategy(code);
  } catch {
    return Response.json({ error: "bad strategy" }, { status: 400 });
  }
  const t = templateById(s.template)!;
  return Response.json(
    {
      name: `${t.title} strategy`,
      symbol: "STRAT",
      description: `${t.title} strategy on Solana pool ${s.pool}, ${s.tf} candles. ${describeStrategy(s)
        .map((r) => `${r.label}: ${r.text}`)
        .join(" ")} Backtested on CoinGecko API data. Full track record: ${origin}`,
      image: `${origin}/api/img/s/${code}.svg`,
      external_url: origin,
      attributes: [
        { trait_type: "template", value: s.template },
        { trait_type: "pool", value: s.pool },
        { trait_type: "timeframe", value: s.tf },
        { trait_type: "fee %", value: s.feePct },
        ...t.params.map((p) => ({ trait_type: p.label, value: s.params[p.key] })),
      ],
      properties: { files: [{ uri: `${origin}/api/img/s/${code}.svg`, type: "image/svg+xml" }], category: "image" },
    },
    { headers: { "cache-control": "public, max-age=86400", "access-control-allow-origin": "*" } },
  );
}
