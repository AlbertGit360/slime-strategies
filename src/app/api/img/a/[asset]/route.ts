import { getStrategy } from "@/lib/solana/registry";
import { nftSvg } from "@/lib/nft-art";
import { mintedAt, strategyArt, svgResponse, type ArtBadge } from "@/lib/strategy-art";

// GET /api/img/a/<strategy asset>[?as=license|run] -> image of a minted strategy (with its on-chain
// name), or of a licence or run of it. The backtest ends at the strategy's mint time, so the image
// shows the track record it was minted with and stays the same. Used by metadata and the site's lists.
export async function GET(req: Request, ctx: RouteContext<"/api/img/a/[asset]">) {
  const address = (await ctx.params).asset.replace(/\.svg$/, "");
  const as = new URL(req.url).searchParams.get("as");
  const [s, at] = await Promise.all([getStrategy(address).catch(() => null), mintedAt(address)]);
  if (!s) return svgResponse({ svg: nftSvg("grid", as === "run", as === "license"), frozen: false });
  const badge: ArtBadge | undefined = as === "license" || as === "run" ? as : s.private ? "private" : undefined;
  const art = await strategyArt(s.strategy, { name: s.strategy.name, badge, at });
  return svgResponse(art);
}
