/**
 * StratMint mark: an equity line that climbs into a freshly minted coin, in the Solana gradient.
 * On load the line draws itself and the coin pops in; then the coin glows softly every few seconds.
 * Hovering the logo replays the draw. All motion is off for prefers-reduced-motion (see globals.css).
 */
export function LogoMark({ size = 28, animated = true }: { size?: number; animated?: boolean }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className={animated ? "sm-logo" : undefined}
      role="img"
      aria-label="StratMint"
    >
      <defs>
        <linearGradient id="sm-g" x1="4" y1="28" x2="28" y2="4" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#9945FF" />
          <stop offset="0.55" stopColor="#7B7BF6" />
          <stop offset="1" stopColor="#14F195" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="30" height="30" rx="8" fill="#111214" stroke="url(#sm-g)" strokeWidth="1.5" />
      <path
        className="sm-line"
        d="M7 22.5 L11.5 17.5 L15.5 20 L21 12.5"
        fill="none"
        stroke="url(#sm-g)"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        pathLength={1}
      />
      <circle className="sm-glow" cx="23.8" cy="9.4" r="5" fill="#14F195" opacity="0" />
      <circle className="sm-coin" cx="23.8" cy="9.4" r="3.4" fill="#14F195" />
      <circle className="sm-coin" cx="23.8" cy="9.4" r="1.5" fill="#111214" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="sm-logo-wrap flex items-center gap-2">
      <LogoMark />
      <span className="flex flex-col leading-none">
        <span className="font-semibold tracking-tight">StratMint</span>
        <span className="mt-0.5 text-[10px] uppercase tracking-[0.18em] text-zinc-500">Proof of Strategy</span>
      </span>
    </span>
  );
}
