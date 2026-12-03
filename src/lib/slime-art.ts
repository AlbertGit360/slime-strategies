import type { TemplateId } from "./strategy/types";

const COLORS: Record<TemplateId, [string, string]> = {
  breakout: ["#ff7a59", "#ffd166"],
  dip: ["#4cc9f0", "#4361ee"],
  grid: ["#80ed99", "#38a3a5"],
  dca: ["#c77dff", "#ff8fab"],
};

/** A small SVG slime for each template: the NFT image. */
export function slimeSvg(template: TemplateId, run = false): string {
  const [a, b] = COLORS[template] ?? COLORS.grid;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
<rect width="400" height="400" fill="#0b1020"/>
<path d="M60 300 C60 170 120 90 200 90 C280 90 340 170 340 300 C340 330 300 335 270 325 C240 340 160 340 130 325 C100 335 60 330 60 300Z" fill="url(#g)"/>
<ellipse cx="160" cy="200" rx="18" ry="26" fill="#0b1020"/><ellipse cx="240" cy="200" rx="18" ry="26" fill="#0b1020"/>
<circle cx="166" cy="190" r="6" fill="#fff"/><circle cx="246" cy="190" r="6" fill="#fff"/>
<path d="M170 250 Q200 275 230 250" stroke="#0b1020" stroke-width="8" fill="none" stroke-linecap="round"/>
${run ? '<circle cx="330" cy="70" r="28" fill="#22c55e"/><path d="M320 56 L346 70 L320 84Z" fill="#0b1020"/>' : ""}
</svg>`;
}
