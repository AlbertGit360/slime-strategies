import { decodeStrategy } from "@/lib/strategy/codec";
import { strategyArt, svgResponse } from "@/lib/strategy-art";

// GET /api/img/s/<code> -> NFT image of a public strategy, drawn from its own backtest.
export async function GET(_req: Request, ctx: RouteContext<"/api/img/s/[code]">) {
  const { code } = await ctx.params;
  let s;
  try {
    s = decodeStrategy(code.replace(/\.svg$/, ""));
  } catch {
    return new Response("bad strategy", { status: 400 });
  }
  return svgResponse(await strategyArt(s));
}
