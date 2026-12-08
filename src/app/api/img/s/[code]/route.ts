import { decodeStrategy } from "@/lib/strategy/codec";
import { strategyArt, svgResponse } from "@/lib/strategy-art";

// GET /api/img/s/<code>?at=<unix> -> image of a public strategy, its backtest ending at `at`.
// Metadata of a strategy not yet indexed points here with the mint hour, so the image is fixed too.
export async function GET(req: Request, ctx: RouteContext<"/api/img/s/[code]">) {
  const { code } = await ctx.params;
  const at = Number(new URL(req.url).searchParams.get("at")) || 0;
  let s;
  try {
    s = decodeStrategy(code.replace(/\.svg$/, ""));
  } catch {
    return new Response("bad strategy", { status: 400 });
  }
  return svgResponse(await strategyArt(s, { at }));
}
