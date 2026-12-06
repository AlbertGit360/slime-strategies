import { getStrategy } from "@/lib/solana/registry";
import { templateById } from "@/lib/strategy/templates";

// NFT metadata for a licence of a strategy: access to its rules (private rules unlock for the holder).
export async function GET(req: Request, ctx: { params: Promise<{ asset: string }> }) {
  const { asset } = await ctx.params;
  const origin = new URL(req.url).origin;
  const s = await getStrategy(asset);
  if (!s) return Response.json({ error: "strategy not found" }, { status: 404 });
  const t = templateById(s.strategy.template)!;
  return Response.json(
    {
      name: `Licence: ${s.strategy.name}`,
      symbol: "SLIMELIC",
      description: `Licence of the ${t.title} strategy "${s.strategy.name}" (${asset}) on Slime Strategies. The holder can use the strategy and reveal its rules if they are private. Backtested on CoinGecko API data.`,
      image: `${origin}/api/img/${s.strategy.template}-license.svg`,
      external_url: `${origin}/s/${asset}`,
      attributes: [
        { trait_type: "strategy", value: asset },
        { trait_type: "template", value: s.strategy.template },
        { trait_type: "visibility", value: s.private ? "private" : "public" },
      ],
      properties: {
        files: [{ uri: `${origin}/api/img/${s.strategy.template}-license.svg`, type: "image/svg+xml" }],
        category: "image",
      },
    },
    { headers: { "access-control-allow-origin": "*", "cache-control": "public, max-age=300" } },
  );
}
