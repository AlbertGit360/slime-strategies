import { decodeStrategy } from "@/lib/strategy/codec";
import { templateById } from "@/lib/strategy/templates";
import { describeStrategy } from "@/lib/strategy/describe";
import { findMinted, thisHour } from "@/lib/strategy-art";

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
  // The image is frozen at mint: the minted NFT's own image, or (before it is indexed) this hour.
  const asset = await findMinted({ code });
  const image = asset ? `${origin}/api/img/a/${asset.address}.svg` : `${origin}/api/img/s/${code}.svg?at=${thisHour()}`;
  return Response.json(
    {
      // The on-chain name the creator gave it; the type until the mint is indexed.
      name: asset?.name || `${t.title} strategy`,
      symbol: "STRAT",
      description: `${t.title} strategy on Solana pool ${s.pool}, ${s.tf} candles. ${describeStrategy(s)
        .map((r) => `${r.label}: ${r.text}`)
        .join(" ")} Backtested on CoinGecko API data. Full track record: ${origin}`,
      image: image,
      external_url: origin,
      attributes: [
        { trait_type: "template", value: s.template },
        { trait_type: "pool", value: s.pool },
        { trait_type: "timeframe", value: s.tf },
        { trait_type: "fee %", value: s.feePct },
        ...t.params.map((p) => ({ trait_type: p.label, value: s.params[p.key] })),
      ],
      properties: { files: [{ uri: image, type: "image/svg+xml" }], category: "image" },
    },
    {
      headers: {
        "cache-control": asset ? "public, max-age=86400" : "public, max-age=60",
        "access-control-allow-origin": "*",
      },
    },
  );
}
