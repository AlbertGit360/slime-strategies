import { decodeStrategy } from "@/lib/strategy/codec";
import { templateById } from "@/lib/strategy/templates";
import { unseal } from "@/lib/strategy/sealed";
import { describeStrategy } from "@/lib/strategy/describe";

// NFT metadata for a private strategy: the strategy type, pool and timeframe are public,
// the parameters stay sealed. The commitment is shown so a later reveal can be checked against it.
export async function GET(req: Request, ctx: RouteContext<"/api/meta/p/[blob]">) {
  const { blob } = await ctx.params;
  const origin = new URL(req.url).origin;
  const [commit, sealed] = blob.split(".");
  let s;
  try {
    s = decodeStrategy(unseal(commit, sealed ?? "").code);
  } catch {
    return Response.json({ error: "bad strategy" }, { status: 400 });
  }
  const t = templateById(s.template)!;
  return Response.json(
    {
      name: `${t.title} strategy (private)`,
      symbol: "STRAT",
      description: `Private ${t.title} strategy on Solana pool ${s.pool}, ${s.tf} candles. ${describeStrategy(s, true)
        .map((r) => `${r.label}: ${r.text}`)
        .join(
          " ",
        )} The parameters are sealed; sha256 commitment ${commit}. Backtested on CoinGecko API data. Full track record: ${origin}`,
      image: `${origin}/api/img/p/${blob}.svg`,
      external_url: origin,
      attributes: [
        { trait_type: "visibility", value: "private" },
        { trait_type: "template", value: s.template },
        { trait_type: "pool", value: s.pool },
        { trait_type: "timeframe", value: s.tf },
        { trait_type: "rules commitment (sha256)", value: commit },
      ],
      properties: { files: [{ uri: `${origin}/api/img/p/${blob}.svg`, type: "image/svg+xml" }], category: "image" },
    },
    { headers: { "cache-control": "public, max-age=86400", "access-control-allow-origin": "*" } },
  );
}
