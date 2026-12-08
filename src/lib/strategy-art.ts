import "server-only";
import { simulate } from "./simulate";
import { curveSvg, nftSvg } from "./nft-art";
import { templateById } from "./strategy/templates";
import { PERIOD_LABEL, type Strategy } from "./strategy/types";

export type ArtBadge = "license" | "run" | "private";

/**
 * The NFT image of a strategy, drawn from its own backtest on CoinGecko candles: the equity curve,
 * the price behind it and its trades. Falls back to the template card if the data is unavailable.
 */
export async function strategyArt(s: Strategy, opts: { name?: string; badge?: ArtBadge } = {}): Promise<string> {
  const t = templateById(s.template)!;
  try {
    const { pool, candles, result: r } = await simulate(s);
    if (r.equity.length < 2) throw new Error("no data");
    const t0 = r.equity[0].t;
    const period = s.days ? PERIOD_LABEL[s.days] : `${r.bars} candles`;
    const name = opts.name?.trim();
    return curveSvg({
      title: name || pool.name,
      subtitle: [t.title, ...(name ? [pool.name] : []), s.tf, period].join(" · "),
      equity: r.equity,
      price: candles.filter((c) => c[0] >= t0).map((c) => ({ t: c[0], v: c[4] })),
      trades: r.trades,
      startCapital: r.startCapital,
      returnPct: r.returnPct,
      maxDrawdownPct: r.maxDrawdownPct,
      closedTrades: r.closedTrades,
      badge: opts.badge,
    });
  } catch {
    return nftSvg(s.template, opts.badge === "run", opts.badge === "license");
  }
}

export const svgResponse = (svg: string) =>
  new Response(svg, {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      // The curve moves with the market: an hour of CDN cache, then refreshed in the background.
      "cache-control": "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
      "access-control-allow-origin": "*",
    },
  });
