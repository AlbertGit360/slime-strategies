import type { TemplateId } from "./strategy/types";

// A clean card per strategy type: the NFT image. A schematic price path shows the idea of the rules.
const ART: Record<TemplateId, { title: string; path: string; extra?: string }> = {
  breakout: {
    title: "BREAKOUT",
    path: "M40 260 L80 250 L120 262 L160 248 L200 258 L240 250 L270 200 L300 170 L330 120 L360 90",
    extra: '<line x1="40" y1="246" x2="360" y2="246" stroke="#52525b" stroke-dasharray="6 6"/>',
  },
  dip: {
    title: "TREND DIP",
    path: "M40 250 L90 220 L130 190 L160 230 L185 245 L210 200 L250 170 L280 200 L300 210 L330 150 L360 120",
    extra: '<circle cx="185" cy="245" r="6" fill="#14F195"/><circle cx="300" cy="210" r="6" fill="#14F195"/>',
  },
  grid: {
    title: "GRID",
    path: "M40 180 L80 220 L110 170 L150 230 L190 160 L230 215 L270 175 L310 225 L360 185",
    extra: [150, 175, 200, 225]
      .map((y) => `<line x1="40" y1="${y}" x2="360" y2="${y}" stroke="#3f3f46" stroke-dasharray="4 6"/>`)
      .join(""),
  },
  custom: {
    title: "CUSTOM",
    path: "M40 240 L80 225 L110 245 L150 215 L180 230 L220 190 L250 205 L290 160 L320 175 L360 120",
    extra: [150, 220, 290]
      .map((x) => `<circle cx="${x}" cy="${x === 150 ? 215 : x === 220 ? 190 : 160}" r="5" fill="#14F195"/>`)
      .join(""),
  },
  dca: {
    title: "DCA",
    path: "M40 200 L80 230 L120 215 L160 245 L200 225 L240 240 L280 200 L320 160 L360 130",
    extra: [80, 160, 240]
      .map((x) => `<line x1="${x}" y1="280" x2="${x}" y2="268" stroke="#14F195" stroke-width="3"/>`)
      .join(""),
  },
};

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const sig = (n: number, d = 0) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(d)}%`;

export interface CurveArt {
  /** Big line: the strategy's name, or its type when the name is not known. */
  title: string;
  /** Small line under it, e.g. "DCA · CLAUDIA / SOL · 15M · 30 DAYS". */
  subtitle: string;
  /** Strategy equity (USD) and the pool's close price over the backtest window, oldest first. */
  equity: { t: number; v: number }[];
  price: { t: number; v: number }[];
  trades: { t: number; side: "buy" | "sell" }[];
  startCapital: number;
  returnPct: number;
  maxDrawdownPct: number;
  closedTrades: number;
  badge?: "license" | "run" | "private";
  /** End of the backtest (unix seconds) when the image is frozen at mint time. */
  asOf?: number;
}

/**
 * NFT image drawn from the strategy itself: its equity curve over the backtest (the silhouette),
 * the pool's price faintly behind it, buy/sell ticks along the bottom and the headline numbers.
 * Same frame, palette and type as the template cards.
 */
export function curveSvg(a: CurveArt): string {
  const X0 = 40,
    X1 = 360,
    Y0 = 158,
    Y1 = 296;
  const t0 = a.equity[0].t,
    t1 = a.equity[a.equity.length - 1].t || t0 + 1;
  const x = (t: number) => X0 + ((t - t0) / Math.max(1, t1 - t0)) * (X1 - X0);
  // At most ~160 points per line: plenty at this size and keeps the SVG small.
  const thin = <T>(arr: T[]) =>
    arr.length <= 160 ? arr : arr.filter((_, i) => i % Math.ceil(arr.length / 160) === 0 || i === arr.length - 1);
  const line = (pts: { t: number; v: number }[], lo: number, hi: number) =>
    thin(pts)
      .map(
        (p, i) =>
          `${i ? "L" : "M"}${x(p.t).toFixed(1)} ${(Y1 - ((p.v - lo) / Math.max(1e-12, hi - lo)) * (Y1 - Y0)).toFixed(1)}`,
      )
      .join(" ");
  const ev = a.equity.map((p) => p.v).concat(a.startCapital);
  const eLo = Math.min(...ev),
    eHi = Math.max(...ev);
  const pv = a.price.map((p) => p.v);
  const eqPath = line(a.equity, eLo, eHi);
  const pricePath = a.price.length > 1 ? line(a.price, Math.min(...pv), Math.max(...pv)) : "";
  const baseY = Y1 - ((a.startCapital - eLo) / Math.max(1e-12, eHi - eLo)) * (Y1 - Y0);
  // One tick per pixel column and side, so hundreds of DCA buys stay readable.
  const ticks = new Map<string, { x: number; side: "buy" | "sell" }>();
  for (const tr of a.trades) {
    if (tr.t < t0 || tr.t > t1) continue;
    const px = Math.round(x(tr.t) / 3) * 3;
    ticks.set(`${tr.side}${px}`, { x: px, side: tr.side });
  }
  const tickSvg = [...ticks.values()]
    .map((k) =>
      k.side === "buy"
        ? `<line x1="${k.x}" y1="312" x2="${k.x}" y2="304" stroke="#14F195" stroke-width="2"/>`
        : `<line x1="${k.x}" y1="312" x2="${k.x}" y2="320" stroke="#9945FF" stroke-width="2"/>`,
    )
    .join("");
  const ret = a.returnPct;
  const badge =
    a.badge === "license"
      ? '<rect x="276" y="36" width="88" height="24" rx="4" fill="none" stroke="#9945FF"/><text x="320" y="53" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="12" font-weight="600" fill="#b98cff">LICENCE</text>'
      : a.badge === "run"
        ? '<rect x="300" y="36" width="64" height="24" rx="4" fill="none" stroke="#14F195"/><text x="332" y="53" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="12" font-weight="600" fill="#14F195">LIVE</text>'
        : a.badge === "private"
          ? '<rect x="280" y="36" width="84" height="24" rx="4" fill="none" stroke="#b45309"/><text x="322" y="53" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="12" font-weight="600" fill="#fbbf24">PRIVATE</text>'
          : "";
  const title = a.title.length > 20 ? `${a.title.slice(0, 19)}…` : a.title;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
<defs>
<linearGradient id="sol" gradientUnits="userSpaceOnUse" x1="40" y1="0" x2="360" y2="0"><stop offset="0" stop-color="#9945FF"/><stop offset="0.5" stop-color="#7B7BF6"/><stop offset="1" stop-color="#14F195"/></linearGradient>
<linearGradient id="solbox" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#9945FF"/><stop offset="1" stop-color="#14F195"/></linearGradient>
<linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14F195" stop-opacity="0.18"/><stop offset="1" stop-color="#9945FF" stop-opacity="0"/></linearGradient>
</defs>
<rect width="400" height="400" fill="#0b0c0e"/>
<rect x="16" y="16" width="368" height="368" rx="10" fill="none" stroke="#27272a"/>
<rect x="40" y="44" width="12" height="12" rx="2" fill="url(#solbox)"/>
<text x="62" y="55" font-family="Helvetica, Arial, sans-serif" font-size="14" font-weight="600" fill="#e4e4e7">StratMint</text>
<text x="40" y="104" font-family="Helvetica, Arial, sans-serif" font-size="26" font-weight="700" letter-spacing="0.5" fill="#fafafa">${esc(title)}</text>
<text x="40" y="128" font-family="Helvetica, Arial, sans-serif" font-size="11" letter-spacing="1.5" fill="#71717a">${esc(a.subtitle.toUpperCase())}</text>
${pricePath ? `<path d="${pricePath}" fill="none" stroke="#3f3f46" stroke-width="1.5" stroke-linejoin="round"/>` : ""}
<line x1="${X0}" y1="${baseY.toFixed(1)}" x2="${X1}" y2="${baseY.toFixed(1)}" stroke="#52525b" stroke-dasharray="4 6"/>
<path d="${eqPath} L${X1} ${Y1} L${X0} ${Y1} Z" fill="url(#fill)"/>
<path d="${eqPath}" fill="none" stroke="url(#sol)" stroke-width="3.5" stroke-linejoin="round" stroke-linecap="round"/>
${tickSvg}
<text x="40" y="346" font-family="Menlo, Consolas, monospace" font-size="15" font-weight="700" fill="${ret >= 0 ? "#14F195" : "#fb7185"}">${sig(ret, Math.abs(ret) < 10 ? 1 : 0)}</text>
<text x="128" y="346" font-family="Menlo, Consolas, monospace" font-size="12" fill="#a1a1aa">DD ${sig(-a.maxDrawdownPct, 0)} · ${a.closedTrades} TRADES</text>
<text x="40" y="368" font-family="Helvetica, Arial, sans-serif" font-size="10" letter-spacing="1" fill="#52525b">BACKTESTED ON COINGECKO API DATA${a.asOf ? ` · ${new Date(a.asOf * 1000).toISOString().slice(0, 10)}` : ""}</text>
${badge}
</svg>`;
}

export function nftSvg(template: TemplateId | "pass", run = false, license = false): string {
  const a =
    template === "pass"
      ? {
          title: "PRO PASS",
          path: "M40 250 L100 250 L140 210 L200 230 L260 170 L310 180 L360 110",
          extra:
            '<text x="40" y="200" font-family="Helvetica, Arial, sans-serif" font-size="13" letter-spacing="2" fill="#a1a1aa">FULL SETTINGS SEARCH</text>',
        }
      : (ART[template] ?? ART.grid);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
<defs>
<linearGradient id="sol" gradientUnits="userSpaceOnUse" x1="40" y1="0" x2="360" y2="0"><stop offset="0" stop-color="#9945FF"/><stop offset="0.5" stop-color="#7B7BF6"/><stop offset="1" stop-color="#14F195"/></linearGradient>
<linearGradient id="solbox" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#9945FF"/><stop offset="1" stop-color="#14F195"/></linearGradient>
<linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14F195" stop-opacity="0.18"/><stop offset="1" stop-color="#9945FF" stop-opacity="0"/></linearGradient>
</defs>
<rect width="400" height="400" fill="#0b0c0e"/>
<rect x="16" y="16" width="368" height="368" rx="10" fill="none" stroke="#27272a"/>
<rect x="40" y="44" width="12" height="12" rx="2" fill="url(#solbox)"/>
<text x="62" y="55" font-family="Helvetica, Arial, sans-serif" font-size="14" font-weight="600" fill="#e4e4e7">StratMint</text>
<text x="40" y="110" font-family="Helvetica, Arial, sans-serif" font-size="30" font-weight="700" letter-spacing="1" fill="#fafafa">${a.title}</text>
<text x="40" y="134" font-family="Helvetica, Arial, sans-serif" font-size="13" letter-spacing="2" fill="#71717a">${template === "pass" ? "MEMBERSHIP" : run ? "PAPER-TRADING RUN" : license ? "STRATEGY LICENCE" : "STRATEGY"} · SOLANA</text>
${a.extra ?? ""}
<path d="${a.path} L360 300 L40 300 Z" fill="url(#fill)"/>
<path d="${a.path}" fill="none" stroke="url(#sol)" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>
<text x="40" y="350" font-family="Helvetica, Arial, sans-serif" font-size="11" letter-spacing="1" fill="#52525b">BACKTESTED ON COINGECKO API DATA</text>
${license ? '<rect x="276" y="36" width="88" height="24" rx="4" fill="none" stroke="#9945FF"/><text x="320" y="53" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="12" font-weight="600" fill="#b98cff">LICENCE</text>' : ""}
${run ? '<rect x="300" y="36" width="64" height="24" rx="4" fill="none" stroke="#14F195"/><text x="332" y="53" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="12" font-weight="600" fill="#14F195">LIVE</text>' : ""}
</svg>`;
}
