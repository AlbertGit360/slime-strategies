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
    extra: [80, 160, 240].map((x) => `<line x1="${x}" y1="280" x2="${x}" y2="268" stroke="#14F195" stroke-width="3"/>`).join(""),
  },
};

export function slimeSvg(template: TemplateId | "pass", run = false, license = false): string {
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
<text x="62" y="55" font-family="Helvetica, Arial, sans-serif" font-size="14" font-weight="600" fill="#e4e4e7">Slime Strategies</text>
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
