"use client";
/* eslint-disable @next/next/no-img-element -- small static SVGs from our own API */

import Link from "next/link";
import { useMemo, useState } from "react";
import type { CatalogRow } from "@/lib/catalog";
import { TEMPLATES, templateById } from "@/lib/strategy/templates";
import { PERIOD_LABEL } from "@/lib/strategy/types";
import { fmtApr, signed, tone } from "@/components/StatCard";
import { BuyButton } from "@/components/BuyButton";
import { fmtSol } from "@/lib/market/config";

type Sort = "score" | "apr" | "return" | "price";

export function MarketTable({ rows }: { rows: CatalogRow[] }) {
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [minApr, setMinApr] = useState("");
  const [minWin, setMinWin] = useState("");
  const [maxDd, setMaxDd] = useState("");
  const [forSale, setForSale] = useState(true);
  const [sort, setSort] = useState<Sort>("score");

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const n = (v: string) => (v.trim() === "" ? null : Number(v));
    const apr = n(minApr);
    const win = n(minWin);
    const dd = n(maxDd);
    const out = rows.filter(
      (r) =>
        (!forSale || r.priceSol !== null || r.resaleFloor !== null || r.originalSale !== null) &&
        (!type || r.template === type) &&
        (!needle || r.token.toLowerCase().includes(needle) || r.name.toLowerCase().includes(needle)) &&
        (apr === null || (r.m?.aprPct ?? -Infinity) >= apr) &&
        (win === null || (r.m?.winRatePct ?? -1) >= win) &&
        (dd === null || (r.m ? r.m.maxDrawdownPct <= dd : false)),
    );
    const key: Record<Sort, (r: CatalogRow) => number> = {
      score: (r) => r.m?.points ?? -2e9,
      apr: (r) => r.m?.aprPct ?? -2e9,
      return: (r) => r.m?.returnPct ?? -2e9,
      price: (r) => -(r.priceSol ?? 1e9),
    };
    return out.sort((a, b) => key[sort](b) - key[sort](a));
  }, [rows, q, type, minApr, minWin, maxDd, forSale, sort]);

  const listed = rows.filter((r) => r.priceSol !== null || r.resaleFloor !== null || r.originalSale !== null).length;

  return (
    <div className="space-y-3">
      <div className="panel grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
        <label className="lg:col-span-2">
          <span className="label">Token or name</span>
          <input className="input mt-1" placeholder="SOL, BONK, JUP…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <label>
          <span className="label">Type</span>
          <select className="input mt-1" value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">All</option>
            {TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="label">Min APR %</span>
          <input
            className="input mt-1 font-mono"
            inputMode="decimal"
            value={minApr}
            onChange={(e) => setMinApr(e.target.value)}
          />
        </label>
        <label>
          <span className="label">Min win rate %</span>
          <input
            className="input mt-1 font-mono"
            inputMode="decimal"
            value={minWin}
            onChange={(e) => setMinWin(e.target.value)}
          />
        </label>
        <label>
          <span className="label">Max drawdown %</span>
          <input
            className="input mt-1 font-mono"
            inputMode="decimal"
            value={maxDd}
            onChange={(e) => setMaxDd(e.target.value)}
          />
        </label>
        <label>
          <span className="label">Sort by</span>
          <select className="input mt-1" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="score">Score</option>
            <option value="apr">APR</option>
            <option value="return">Return</option>
            <option value="price">Price (low first)</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-zinc-300 lg:col-span-7">
          <input
            type="checkbox"
            checked={forSale}
            onChange={(e) => setForSale(e.target.checked)}
            className="accent-zinc-200"
          />
          For sale only ({listed} of {rows.length} strategies)
        </label>
      </div>

      {list.length ? (
        <div className="panel overflow-x-auto p-0">
          <table className="w-full min-w-[960px] text-sm">
            <thead className="border-b border-zinc-800 text-left text-[11px] uppercase tracking-wider text-zinc-500 [&_th]:px-3 [&_th]:py-2.5 [&_th]:font-medium">
              <tr>
                <th>Strategy</th>
                <th>Market</th>
                <th className="text-right">Return</th>
                <th className="text-right">APR</th>
                <th className="text-right">Win rate</th>
                <th className="text-right">Max DD</th>
                <th className="text-right">Trades</th>
                <th className="text-right">Price</th>
              </tr>
            </thead>
            <tbody className="[&_td]:px-3 [&_td]:py-2.5">
              {list.map((r) => {
                const t = templateById(r.template)!;
                return (
                  <tr key={r.address} className="border-t border-zinc-800/70 first:border-t-0 hover:bg-zinc-900/60">
                    <td>
                      <div className="flex items-center gap-3">
                        <img
                          src={`/api/img/a/${r.address}.svg`}
                          alt=""
                          width={40}
                          height={40}
                          className="rounded border border-zinc-800"
                        />
                        <div>
                          <Link href={`/s/${r.address}`} className="font-medium text-zinc-100 hover:underline">
                            {r.name || t.title}
                          </Link>
                          <div className="text-xs text-zinc-500">
                            {t.title} · {r.private ? <span className="text-amber-400">private</span> : "public"} · {r.runs}{" "}
                            run
                            {r.runs === 1 ? "" : "s"}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="text-zinc-400">
                      {r.market}
                      <div className="text-xs text-zinc-500">
                        {r.tf} · {r.days ? PERIOD_LABEL[r.days] : "1000 candles"}
                      </div>
                    </td>
                    {r.m ? (
                      <>
                        <td className={`text-right font-mono tabular-nums ${tone(r.m.returnPct)}`}>
                          {signed(r.m.returnPct)}
                        </td>
                        <td className={`text-right font-mono tabular-nums ${tone(r.m.aprPct ?? 0)}`}>
                          {fmtApr(r.m.aprPct)}
                        </td>
                        <td className="text-right font-mono tabular-nums">
                          {r.m.winRatePct === null ? "—" : `${r.m.winRatePct.toFixed(0)}%`}
                        </td>
                        <td className="text-right font-mono tabular-nums text-zinc-400">
                          -{r.m.maxDrawdownPct.toFixed(1)}%
                        </td>
                        <td className="text-right font-mono tabular-nums text-zinc-400">{r.m.closedTrades}</td>
                      </>
                    ) : (
                      <td colSpan={5} className="text-right text-zinc-500">
                        No CoinGecko data
                      </td>
                    )}
                    <td className="text-right">
                      <div className="inline-flex flex-col items-end gap-0.5">
                        {r.priceSol !== null ? (
                          <>
                            <BuyButton
                              asset={r.address}
                              priceSol={r.priceSol}
                              seller={r.owner}
                              kind="license"
                              licensees={r.licensees}
                              soldOut={r.supply !== null && r.sold >= r.supply}
                              small
                            />
                            <span className="text-[11px] text-zinc-500">
                              {r.sold}
                              {r.supply !== null ? `/${r.supply}` : ""} sold
                            </span>
                          </>
                        ) : (
                          r.resaleFloor === null &&
                          r.originalSale === null && <span className="text-xs text-zinc-500">not for sale</span>
                        )}
                        {r.resaleFloor !== null && (
                          <Link href={`/s/${r.address}`} className="text-[11px] text-zinc-400 hover:underline">
                            resale from {fmtSol(r.resaleFloor)}
                          </Link>
                        )}
                        {r.originalSale !== null && (
                          <Link href={`/s/${r.address}`} className="text-[11px] text-zinc-400 hover:underline">
                            original {fmtSol(r.originalSale)}
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-zinc-500">No strategies match these filters.</p>
      )}
    </div>
  );
}
