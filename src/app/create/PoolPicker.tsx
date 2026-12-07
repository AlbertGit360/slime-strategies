"use client";

import { useRef, useState } from "react";
import type { PoolInfo } from "@/lib/pools";
import { isPoolAddress } from "@/lib/strategy/codec";
import { fmtPrice, fmtUsd } from "@/components/Stats";
import { CoinGeckoAttribution } from "@/components/CoinGeckoAttribution";

type Status = { kind: "idle" } | { kind: "loading"; what: "search" | "address" } | { kind: "error"; message: string };

interface Group {
  label: string;
  pools: PoolInfo[];
}

/**
 * Pool picker: type a ticker (ANT, BONK, JUP) or a token name and pick one of its active Solana
 * pools, or paste a pool or token address and see right away whether CoinGecko has it.
 * With an empty query it lists the major and trending pools.
 */
export function PoolPicker({
  major,
  trending,
  value,
  onChange,
}: {
  major: PoolInfo[];
  trending: PoolInfo[];
  value: PoolInfo | null;
  onChange: (p: PoolInfo) => void;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<Group | null>(null);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  const [active, setActive] = useState(0);
  const seq = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const q = query.trim();
  const groups: Group[] = q
    ? found
      ? [found]
      : []
    : [
        { label: "Major pools · by liquidity", pools: major },
        { label: "Trending long tail · liquidity over $150K", pools: trending },
      ].filter((g) => g.pools.length);
  const flat = groups.flatMap((g) => g.pools);

  // Look the text up on CoinGecko as it is typed: a pasted address is checked as a pool first,
  // then as a token; anything else is a ticker or name search (debounced). Stale answers are dropped.
  function lookup(text: string) {
    setQuery(text);
    setOpen(true);
    setFound(null);
    setActive(0);
    if (timer.current) clearTimeout(timer.current);
    const id = ++seq.current;
    const t = text.trim();
    if (t.length < 2) return setStatus({ kind: "idle" });
    const isAddr = isPoolAddress(t);
    setStatus({ kind: "loading", what: isAddr ? "address" : "search" });
    timer.current = setTimeout(
      async () => {
        try {
          if (isAddr) {
            const r = await fetch(`/api/pool?address=${t}`);
            if (r.ok) {
              const p: PoolInfo = await r.json();
              if (id === seq.current) pick(p);
              return;
            }
          }
          const r = await fetch(`/api/pools/search?q=${encodeURIComponent(t)}`);
          const j = await r.json();
          if (id !== seq.current) return;
          if (!r.ok) throw new Error(j.error ?? "CoinGecko search failed");
          const pools: PoolInfo[] = j.pools ?? [];
          if (!pools.length)
            return setStatus({
              kind: "error",
              message: isAddr
                ? "CoinGecko has no Solana pool or token with this address."
                : `No active Solana pools for “${t}” (liquidity over $10K).`,
            });
          setFound({ label: isAddr ? "Pools of this token" : `Pools for “${t}” · by liquidity`, pools });
          setStatus({ kind: "idle" });
          setOpen(true);
        } catch (e) {
          if (id === seq.current) setStatus({ kind: "error", message: (e as Error).message });
        }
      },
      isAddr ? 0 : 300,
    );
  }

  function pick(p: PoolInfo) {
    seq.current++;
    onChange(p);
    setQuery("");
    setFound(null);
    setOpen(false);
    setStatus({ kind: "idle" });
  }

  function onKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setOpen(true);
      setActive((i) => Math.min(i + 1, flat.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && open && flat[active]) {
      e.preventDefault();
      pick(flat[active]);
    } else if (e.key === "Escape") setOpen(false);
  }

  return (
    <div className="card space-y-2">
      <div className="text-sm font-medium text-zinc-200">1. Market</div>

      {value && <PoolSummary p={value} />}

      <div className="relative">
        <input
          className="input text-sm"
          placeholder="Token (ANT, BONK, JUP…) or address"
          value={query}
          onChange={(e) => lookup(e.target.value)}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKey}
          spellCheck={false}
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-controls="pool-options"
        />
        {open && groups.length > 0 && (
          <div
            id="pool-options"
            role="listbox"
            className="absolute z-20 mt-1 max-h-96 w-[min(34rem,calc(100vw-2rem))] overflow-auto rounded-md border border-zinc-700 bg-[#0f1012] shadow-xl"
          >
            {groups.map((g) => (
              <div key={g.label}>
                <div className="sticky top-0 bg-[#0f1012] px-3 pb-1 pt-2 text-[10px] uppercase tracking-wider text-zinc-500">
                  {g.label}
                </div>
                {g.pools.map((p) => {
                  const i = flat.indexOf(p);
                  return (
                    <button
                      key={p.address}
                      type="button"
                      role="option"
                      aria-selected={i === active}
                      // mousedown, so the pick lands before the input's blur closes the list
                      onMouseDown={(e) => (e.preventDefault(), pick(p))}
                      onMouseEnter={() => setActive(i)}
                      className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs ${i === active ? "bg-zinc-800" : ""} ${p.address === value?.address ? "text-emerald-300" : "text-zinc-200"}`}
                    >
                      <TokenIcon p={p} />
                      <span className="min-w-0 flex-1 truncate">
                        <span className="font-medium">{p.name}</span> <span className="text-zinc-500">· {p.dex}</span>
                      </span>
                      <span className="w-24 shrink-0 text-right font-mono text-[11px] text-zinc-400">
                        liq {fmtUsd(p.liquidityUsd)}
                      </span>
                      <span className="w-24 shrink-0 text-right font-mono text-[11px] text-zinc-500">
                        vol {fmtUsd(p.volume24h)}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex justify-between gap-2 text-xs">
        <span className={status.kind === "error" ? "text-rose-400" : "text-zinc-500"}>
          {status.kind === "loading"
            ? status.what === "address"
              ? "Checking the address on CoinGecko…"
              : "Searching CoinGecko…"
            : status.kind === "error"
              ? status.message
              : "Ticker, name, pool or token address."}
        </span>
        <CoinGeckoAttribution />
      </div>
    </div>
  );
}

function TokenIcon({ p }: { p: PoolInfo }) {
  return p.baseImage ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={p.baseImage} alt="" width={18} height={18} className="h-[18px] w-[18px] shrink-0 rounded-full" />
  ) : (
    <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full bg-zinc-800 text-[9px] text-zinc-400">
      {p.baseSymbol.slice(0, 2)}
    </span>
  );
}

/** The chosen pool, confirmed by CoinGecko: what the backtest will run on. */
function PoolSummary({ p }: { p: PoolInfo }) {
  return (
    <div className="rounded-md border border-emerald-900/60 bg-emerald-950/20 p-2.5">
      <div className="flex items-center gap-2">
        <TokenIcon p={p} />
        <span className="min-w-0">
          <span className="block truncate font-medium text-zinc-100">{p.name}</span>
          <span className="block truncate text-[11px] text-zinc-400">{p.dex}</span>
        </span>
        <span className="ml-auto shrink-0 text-[10px] uppercase tracking-wider text-emerald-400">✓ on CoinGecko</span>
      </div>
      <div className="mt-1.5 grid grid-cols-3 gap-2 text-[11px]">
        <div>
          <div className="text-zinc-500">Price</div>
          <div className="font-mono text-zinc-200">
            {fmtPrice(p.priceUsd)}
            {p.change24h !== null && Math.abs(p.change24h) < 1000 && (
              <span className={p.change24h >= 0 ? "text-emerald-400" : "text-rose-400"}>
                {" "}
                {p.change24h >= 0 ? "+" : ""}
                {p.change24h.toFixed(1)}%
              </span>
            )}
          </div>
        </div>
        <div>
          <div className="text-zinc-500">Liquidity</div>
          <div className="font-mono text-zinc-200">{fmtUsd(p.liquidityUsd)}</div>
        </div>
        <div>
          <div className="text-zinc-500">Volume 24h</div>
          <div className="font-mono text-zinc-200">{fmtUsd(p.volume24h)}</div>
        </div>
      </div>
      <div className="mt-1.5 truncate font-mono text-[10px] text-zinc-500" title={p.address}>
        {p.address}
        {p.createdAt && ` · since ${new Date(p.createdAt).toLocaleDateString("en-GB")}`}
      </div>
    </div>
  );
}
