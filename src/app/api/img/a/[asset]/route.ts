import { getStrategy } from "@/lib/solana/registry";
import { nftSvg } from "@/lib/nft-art";
import { strategyArt, svgResponse, type ArtBadge } from "@/lib/strategy-art";

// GET /api/img/a/<strategy asset>[?as=license|run] -> image of a minted strategy (with its on-chain
// name), or of a licence or run of it. Used by licence and run metadata and by the site's lists.
export async function GET(req: Request, ctx: RouteContext<"/api/img/a/[asset]">) {
  const { asset } = await ctx.params;
  const as = new URL(req.url).searchParams.get("as");
  const s = await getStrategy(asset.replace(/\.svg$/, "")).catch(() => null);
  if (!s) return svgResponse(nftSvg("grid", as === "run", as === "license"));
  const badge: ArtBadge | undefined = as === "license" || as === "run" ? as : s.private ? "private" : undefined;
  return svgResponse(await strategyArt(s.strategy, { name: s.strategy.name, badge }));
}
