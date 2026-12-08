import "server-only";
import { simulate } from "./simulate";
import { curveSvg, nftSvg } from "./nft-art";
import { listStrategies, mintTime } from "./solana/registry";
import { templateById } from "./strategy/templates";
import { PERIOD_LABEL, type Strategy } from "./strategy/types";

export type ArtBadge = "license" | "run" | "private";

/**
 * The NFT image of a strategy, drawn from its own backtest on CoinGecko candles: the equity curve,
 * the price behind it and its trades. With `at` (unix seconds, the mint time) the backtest ends
 * there, so the picture is the track record the NFT was minted with and never changes.
 * Falls back to the template card if the data is unavailable (`frozen` is then false).
 */
export async function strategyArt(
  s: Strategy,
  opts: { name?: string; badge?: ArtBadge; at?: number } = {},
): Promise<{ svg: string; frozen: boolean }> {
  const t = templateById(s.template)!;
  const at = opts.at && opts.at > 0 ? opts.at : 0;
  try {
    const { pool, candles, result: r } = await simulate(s, 0, at);
    if (r.equity.length < 2) throw new Error("no data");
    const t0 = r.equity[0].t;
    const period = s.days ? PERIOD_LABEL[s.days] : `${r.bars} candles`;
    const name = opts.name?.trim();
    const svg = curveSvg({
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
      asOf: at || undefined,
    });
    return { svg, frozen: at > 0 };
  } catch {
    return { svg: nftSvg(s.template, opts.badge === "run", opts.badge === "license"), frozen: false };
  }
}

/** Mint time of a strategy NFT, or 0 while its mint transaction is not visible yet. */
export const mintedAt = (asset: string) =>
  mintTime(asset)
    .then((m) => m.time)
    .catch(() => 0);

/**
 * The minted strategy NFT a metadata URI belongs to: public ones by their rules code, private ones
 * by their commitment, with its on-chain name. Null before the mint is indexed.
 */
export async function findMinted(
  by: { code: string } | { commit: string },
): Promise<{ address: string; name: string } | null> {
  const all = await listStrategies().catch(() => []);
  const hit = all.find((x) => ("code" in by ? !x.private && x.code === by.code : x.private && x.commit === by.commit));
  return hit ? { address: hit.address, name: hit.strategy.name } : null;
}

/** Unix time rounded down to the hour: the freeze point for an image not yet tied to a mint. */
export const thisHour = () => Math.floor(Date.now() / 3_600_000) * 3600;

export const svgResponse = ({ svg, frozen }: { svg: string; frozen: boolean }) =>
  new Response(svg, {
    headers: {
      "content-type": "image/svg+xml; charset=utf-8",
      // A frozen image never changes: cache it for good. A fallback card is retried after an hour.
      "cache-control": frozen
        ? "public, max-age=31536000, immutable"
        : "public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400",
      "access-control-allow-origin": "*",
    },
  });
