"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { TEMPLATES } from "@/lib/strategy/templates";
import type { TemplateId } from "@/lib/strategy/types";
import { fmtLicence } from "@/lib/market/config";
import { fmtApr, signed, tone } from "@/components/StatCard";

export interface BoardRow {
  rank: number | null;
  address: string;
  name: string;
  template: TemplateId;
  templateTitle: string;
  private: boolean;
  pool: string;
  dex: string;
  tf: string;
  /** Null when CoinGecko has no candles for the pool. */
  m: {
    returnPct: number;
    aprPct: number | null;
    winRatePct: number | null;
    maxDrawdownPct: number;
    vsHoldPct: number;
    closedTrades: number;
  } | null;
  runs: number;
  /** Licence price (0 = free), null when licences are not on sale. */
  priceSol: number | null;
}

// The chosen view is remembered in this browser (and is "list" while the page is server-rendered).
const VIEW_KEY = "stratmint.board.view";
const readView = () => (localStorage.getItem(VIEW_KEY) === "grid" ? "grid" : "list");
const subscribeView = (cb: () => void) => {
  window.addEventListener("storage", cb);
  window.addEventListener(VIEW_KEY, cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener(VIEW_KEY, cb);
  };
};
const pick = (v: "list" | "grid") => {
  localStorage.setItem(VIEW_KEY, v);
  window.dispatchEvent(new Event(VIEW_KEY));
};

/** Leaderboard with a text search, a filter by strategy type and a list or grid view. */
export function LeaderboardView({ rows }: { rows: BoardRow[] }) {
  const [q, setQ] = useState("");
  const [type, setType] = useState<TemplateId | "all">("all");
  const view = useSyncExternalStore(subscribeView, readView, () => "list" as const);

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const r of rows) c[r.template] = (c[r.template] ?? 0) + 1;
    return c;
  }, [rows]);
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (type === "all" || r.template === type) &&
        (!needle || [r.name, r.pool, r.dex, r.templateTitle, r.address].some((x) => x.toLowerCase().includes(needle))),
    );
  }, [rows, q, type]);

  return (
    <div className="space-y-3">
      <div className="relative max-w-xl">
        <svg
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-zinc-500"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          aria-hidden
        >
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-3.5-3.5" />
        </svg>
        <input
          className="input pl-9"
          placeholder="Search strategies, tokens or pools"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {([["all", "All", rows.length]] as [TemplateId | "all", string, number][])
          .concat(TEMPLATES.map((t) => [t.id, t.title, counts[t.id] ?? 0]))
          .map(([id, title, n]) => (
            <button
              key={id}
              onClick={() => setType(id)}
              className={`rounded-lg border px-3 py-1.5 text-sm transition-colors ${
                type === id
                  ? "border-zinc-500 bg-zinc-800/70 text-zinc-100"
                  : "border-zinc-800 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
              }`}
            >
              {title} <span className="font-mono text-xs text-zinc-500">{n}</span>
            </button>
          ))}
        <div className="ml-auto flex rounded-lg border border-zinc-800 p-0.5" role="group" aria-label="View">
          {(["list", "grid"] as const).map((v) => (
            <button
              key={v}
              onClick={() => pick(v)}
              aria-pressed={view === v}
              title={v === "list" ? "List" : "Grid"}
              className={`grid h-8 w-8 place-items-center rounded-md ${view === v ? "bg-zinc-800 text-zinc-100" : "text-zinc-500 hover:text-zinc-200"}`}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                {v === "list" ? (
                  <path d="M4 6h16M4 12h16M4 18h16" strokeLinecap="round" />
                ) : (
                  <>
                    <rect x="4" y="4" width="7" height="7" rx="1.5" />
                    <rect x="13" y="4" width="7" height="7" rx="1.5" />
                    <rect x="4" y="13" width="7" height="7" rx="1.5" />
                    <rect x="13" y="13" width="7" height="7" rx="1.5" />
                  </>
                )}
              </svg>
            </button>
          ))}
        </div>
      </div>

      {!shown.length ? (
        <p className="panel text-sm text-zinc-500">No strategies match.</p>
      ) : view === "grid" ? (
        <Grid rows={shown} />
      ) : (
        <List rows={shown} />
      )}
    </div>
  );
}

const Thumb = ({ address, size }: { address: string; size: number }) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src={`/api/img/a/${address}.svg`} alt="" width={size} height={size} className="rounded border border-zinc-800" />
);

const Kind = ({ r }: { r: BoardRow }) => (
  <>
    {r.templateTitle} · {r.private ? <span className="text-amber-400">private</span> : "public"}
  </>
);

function Grid({ rows }: { rows: BoardRow[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {rows.map((r) => (
        <Link
          key={r.address}
          href={`/s/${r.address}`}
          className="group overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950 transition-colors hover:border-zinc-600"
        >
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/img/a/${r.address}.svg`} alt="" className="aspect-square w-full" loading="lazy" />
          </div>
          <div className="space-y-1.5 p-3">
            <div className="truncate font-medium text-zinc-100 group-hover:underline">
              {r.rank !== null && <span className="mr-1.5 font-mono text-xs text-zinc-500">#{r.rank}</span>}
              {r.name}
            </div>
            <div className="truncate text-xs text-zinc-500">
              <Kind r={r} /> · {r.pool}
            </div>
            {r.m ? (
              <div className="flex items-baseline justify-between font-mono text-xs tabular-nums">
                <span className={`text-sm ${tone(r.m.returnPct)}`}>{signed(r.m.returnPct)}</span>
                <span className="text-zinc-400">
                  {r.m.winRatePct === null ? "—" : `${r.m.winRatePct.toFixed(0)}%`} win · -{r.m.maxDrawdownPct.toFixed(0)}%
                </span>
              </div>
            ) : (
              <div className="text-xs text-zinc-500">No CoinGecko data</div>
            )}
            <div className="flex justify-between text-[11px] text-zinc-500">
              <span>{r.runs} runs</span>
              <span className={r.priceSol !== null ? "text-zinc-200" : ""}>
                {r.priceSol !== null ? `licence ${fmtLicence(r.priceSol)}` : "not for sale"}
              </span>
            </div>
          </div>
        </Link>
      ))}
    </div>
  );
}

function List({ rows }: { rows: BoardRow[] }) {
  return (
    <div className="panel overflow-x-auto p-0">
      <table className="w-full min-w-[860px] text-sm">
        <thead className="border-b border-zinc-800 text-left text-[11px] uppercase tracking-wider text-zinc-500 [&_th]:px-3 [&_th]:py-2.5 [&_th]:font-medium">
          <tr>
            <th className="w-10">#</th>
            <th>Strategy</th>
            <th>Market</th>
            <th className="text-right">Return</th>
            <th className="text-right">APR</th>
            <th className="text-right">Win rate</th>
            <th className="text-right">Max DD</th>
            <th className="text-right">vs hold</th>
            <th className="text-right">Trades</th>
            <th className="text-right">Runs</th>
          </tr>
        </thead>
        <tbody className="[&_td]:px-3 [&_td]:py-2.5">
          {rows.map((r) => (
            <tr key={r.address} className="border-t border-zinc-800/70 first:border-t-0 hover:bg-zinc-900/60">
              <td className="font-mono text-zinc-500">{r.rank ?? "–"}</td>
              <td>
                <div className="flex items-center gap-3">
                  <Thumb address={r.address} size={40} />
                  <div>
                    <Link href={`/s/${r.address}`} className="font-medium text-zinc-100 hover:underline">
                      {r.name}
                    </Link>
                    <div className="text-xs text-zinc-500">
                      <Kind r={r} />
                    </div>
                  </div>
                </div>
              </td>
              <td className="text-zinc-400">
                {r.pool}
                <div className="text-xs text-zinc-500">
                  {r.dex ? `${r.dex} · ` : ""}
                  {r.tf}
                </div>
              </td>
              {r.m ? (
                <>
                  <td className={`text-right font-mono tabular-nums ${tone(r.m.returnPct)}`}>{signed(r.m.returnPct)}</td>
                  <td className={`text-right font-mono tabular-nums ${tone(r.m.aprPct ?? 0)}`}>{fmtApr(r.m.aprPct)}</td>
                  <td className="text-right font-mono tabular-nums">
                    {r.m.winRatePct === null ? "—" : `${r.m.winRatePct.toFixed(0)}%`}
                  </td>
                  <td className="text-right font-mono tabular-nums text-zinc-400">-{r.m.maxDrawdownPct.toFixed(1)}%</td>
                  <td className={`text-right font-mono tabular-nums ${tone(r.m.vsHoldPct)}`}>{signed(r.m.vsHoldPct)}</td>
                  <td className="text-right font-mono tabular-nums text-zinc-400">{r.m.closedTrades}</td>
                </>
              ) : (
                <td colSpan={6} className="text-right text-zinc-500">
                  No CoinGecko data for this pool
                </td>
              )}
              <td className="text-right font-mono tabular-nums text-zinc-400">{r.runs}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
