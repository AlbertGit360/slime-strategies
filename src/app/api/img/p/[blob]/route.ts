import { decodeStrategy } from "@/lib/strategy/codec";
import { unseal } from "@/lib/strategy/sealed";
import { strategyArt, svgResponse } from "@/lib/strategy-art";

// GET /api/img/p/<commit>.<sealed>?at=<unix> -> image of a private strategy. The server opens the
// rules only to run the backtest; the image shows the results, never the parameters.
export async function GET(req: Request, ctx: RouteContext<"/api/img/p/[blob]">) {
  const { blob } = await ctx.params;
  const at = Number(new URL(req.url).searchParams.get("at")) || 0;
  const [commit, sealed] = blob.replace(/\.svg$/, "").split(".");
  let s;
  try {
    s = decodeStrategy(unseal(commit, sealed ?? "").code);
  } catch {
    return new Response("bad strategy", { status: 400 });
  }
  return svgResponse(await strategyArt(s, { badge: "private", at }));
}
