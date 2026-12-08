import { getStrategy } from "@/lib/solana/registry";
import { templateById } from "@/lib/strategy/templates";

// NFT metadata for a run: a paper-trading copy of a strategy, started at its mint time.
export async function GET(req: Request, ctx: RouteContext<"/api/meta/r/[asset]">) {
  const { asset } = await ctx.params;
  const origin = new URL(req.url).origin;
  const s = await getStrategy(asset);
  if (!s) return Response.json({ error: "strategy not found" }, { status: 404 });
  const t = templateById(s.strategy.template)!;
  return Response.json(
    {
      name: `Paper run: ${s.strategy.name}`,
      symbol: "STRATRUN",
      description: `Paper-trading run of the ${t.title} strategy "${s.strategy.name}" (${asset}). It starts at this NFT's mint time; results use CoinGecko API data.`,
      image: `${origin}/api/img/a/${asset}.svg?as=run`,
      external_url: `${origin}/s/${asset}`,
      attributes: [
        { trait_type: "strategy", value: asset },
        { trait_type: "template", value: s.strategy.template },
      ],
      properties: { files: [{ uri: `${origin}/api/img/a/${asset}.svg?as=run`, type: "image/svg+xml" }], category: "image" },
    },
    { headers: { "access-control-allow-origin": "*", "cache-control": "public, max-age=300" } },
  );
}
