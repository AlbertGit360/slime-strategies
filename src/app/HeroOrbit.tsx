"use client";

import { useEffect, useState } from "react";
import { LogoMark } from "@/components/Logo";

/** What orbits the logo: the strategy types and the things a strategy NFT can do. */
const ITEMS: { id: string; title: string; text: string; color: string; icon: React.ReactNode }[] = [
  {
    id: "breakout",
    title: "Breakout",
    text: "buys new highs, rides them with a trailing stop",
    color: "#14F195",
    icon: (
      <>
        <path d="M3 10h18" strokeDasharray="2 2.5" opacity="0.6" />
        <path d="M3 19l5-5 3 2 4-5 3-6" />
        <path d="M15 5h3v3" />
      </>
    ),
  },
  {
    id: "dip",
    title: "Trend dip",
    text: "buys pullbacks inside an uptrend",
    color: "#7B7BF6",
    icon: <path d="M3 6l5 8 3-3 3 6 7-12" />,
  },
  {
    id: "grid",
    title: "Grid",
    text: "limit orders on levels below the price",
    color: "#38bdf8",
    icon: (
      <>
        <path d="M3 6h18M3 12h18M3 18h18" opacity="0.55" />
        <path d="M6 18l4-6 4 6 4-12" />
      </>
    ),
  },
  {
    id: "dca",
    title: "DCA",
    text: "buys slices on a schedule, sells at a target",
    color: "#f59e0b",
    icon: <path d="M5 20v-4M10 20v-7M15 20v-10M20 20V5" />,
  },
  {
    id: "custom",
    title: "Custom",
    text: "your own RSI, EMA and price rules",
    color: "#f472b6",
    icon: <path d="M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14" />,
  },
  {
    id: "private",
    title: "Private",
    text: "rules sealed behind a sha256 commitment",
    color: "#fb7185",
    icon: (
      <>
        <rect x="5" y="11" width="14" height="9" rx="2" />
        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </>
    ),
  },
  {
    id: "licence",
    title: "Licences",
    text: "sell them, give them free, resell with 5% royalty",
    color: "#9945FF",
    icon: (
      <>
        <path d="M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4z" />
        <path d="M14 7v10" strokeDasharray="1.5 2" />
      </>
    ),
  },
  {
    id: "run",
    title: "Paper run",
    text: "a live track record from the mint block",
    color: "#22d3ee",
    icon: <path d="M3 12h4l2-5 4 10 2-5h6" />,
  },
];

/**
 * Hero art: the StratMint mark with the strategy types orbiting around it. The ring turns slowly
 * (the tiles stay upright); one tile at a time is highlighted and described below. Hover a tile to
 * read it; the ring pauses while the pointer is over it.
 */
export function HeroOrbit() {
  const [active, setActive] = useState(0);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    if (hover !== null) return;
    const t = setInterval(() => setActive((i) => (i + 1) % ITEMS.length), 2800);
    return () => clearInterval(t);
  }, [hover]);
  const cur = ITEMS[hover ?? active];
  const R = 42; // ring radius, % of the box

  return (
    <div className="flex flex-col items-center gap-4">
      <div className="hero-orbit relative aspect-square w-full max-w-[380px]">
        <div className="absolute inset-[18%] rounded-full border border-zinc-800/80" aria-hidden />
        <div className="absolute inset-[4%] rounded-full border border-dashed border-zinc-800/60" aria-hidden />
        <div className="absolute inset-0 grid place-items-center">
          <div className="hero-logo w-[44%]">
            <LogoMark size={168} />
          </div>
        </div>
        <div className="hero-ring absolute inset-0">
          {ITEMS.map((it, i) => {
            const a = (i / ITEMS.length) * 2 * Math.PI - Math.PI / 2;
            const on = (hover ?? active) === i;
            return (
              <button
                key={it.id}
                type="button"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                aria-label={`${it.title}: ${it.text}`}
                className="absolute -translate-x-1/2 -translate-y-1/2"
                style={{ left: `${50 + R * Math.cos(a)}%`, top: `${50 + R * Math.sin(a)}%` }}
              >
                <span
                  className={`hero-tile grid h-12 w-12 place-items-center rounded-xl border bg-zinc-950 transition-all duration-300 ${
                    on ? "scale-110 border-zinc-500" : "border-zinc-800"
                  }`}
                  style={on ? { boxShadow: `0 0 24px -4px ${it.color}` } : undefined}
                >
                  <svg
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke={it.color}
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    {it.icon}
                  </svg>
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="h-10 text-center font-mono" aria-live="polite">
        <div className="text-sm font-semibold" style={{ color: cur.color }}>
          {cur.title}
        </div>
        <div className="text-[11px] text-zinc-500">{cur.text}</div>
      </div>
    </div>
  );
}
