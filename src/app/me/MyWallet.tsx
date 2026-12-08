"use client";
/* eslint-disable @next/next/no-img-element -- small static SVGs from our own API */

import Link from "next/link";
import { useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { templateById } from "@/lib/strategy/templates";
import { CoinGeckoAttribution } from "@/components/CoinGeckoAttribution";
import type { TemplateId, Timeframe } from "@/lib/strategy/types";
import { fmtLicence } from "@/lib/market/config";
import { SellControl } from "@/components/SellControl";
import { LicenseTerms } from "@/components/LicenseTerms";

interface Metrics {
  returnPct: number;
  aprPct: number | null;
  winRatePct: number | null;
  maxDrawdownPct: number;
  closedTrades: number;
}
interface Card {
  address: string;
  name: string;
  template: TemplateId;
  tf: Timeframe;
  private: boolean;
  creator: string;
  owner: string;
  priceSol: number | null;
  supply: number | null;
  sold: number;
  /** Resale price of the original, if on sale. */
  sale: number | null;
  license: { address: string; name: string; sale: number | null } | null;
}
interface Data {
  wallet: string;
  created: (Card & { market: string; m: Metrics | null })[];
  owned: (Card & { market: string; m: Metrics | null })[];
  runs: {
    address: string;
    start: number | null;
    strategy: Card | null;
    strategyAddress: string;
    mine: boolean;
    market: string | null;
    m: Metrics | null;
  }[];
}

type Tab = "created" | "listed" | "runs" | "owned";
const signed = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(1)}%`;
const tone = (n: number) => (n > 0 ? "text-emerald-400" : n < 0 ? "text-rose-400" : "");
const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

function MetricCells({ m }: { m: Metrics | null }) {
  if (!m)
    return (
      <td colSpan={4} className="text-right text-zinc-500">
        no data yet
      </td>
    );
  return (
    <>
      <td className={`text-right font-mono tabular-nums ${tone(m.returnPct)}`}>{signed(m.returnPct)}</td>
      <td className="text-right font-mono tabular-nums">{m.winRatePct === null ? "—" : `${m.winRatePct.toFixed(0)}%`}</td>
      <td className="text-right font-mono tabular-nums text-zinc-400">-{m.maxDrawdownPct.toFixed(1)}%</td>
      <td className="text-right font-mono tabular-nums text-zinc-400">{m.closedTrades}</td>
    </>
  );
}

function Thumb({ asset, as }: { asset: string; as?: "license" | "run" }) {
  return (
    <img
      src={`/api/img/a/${asset}.svg${as ? `?as=${as}` : ""}`}
      alt=""
      width={40}
      height={40}
      className="rounded border border-zinc-800"
    />
  );
}

const TH =
  "border-b border-zinc-800 text-left text-[11px] uppercase tracking-wider text-zinc-500 [&_th]:px-3 [&_th]:py-2.5 [&_th]:font-medium";

export function MyWallet() {
  const wallet = useWallet();
  const modal = useWalletModal();
  const addr = wallet.publicKey?.toBase58() ?? "";
  const [tab, setTab] = useState<Tab>("created");
  const [nonce, setNonce] = useState(0);
  // Results are keyed by wallet, so switching wallets never shows the previous one's data.
  const [loaded, setLoaded] = useState<{
    wallet: string;
    data?: Data;
    error?: string;
  } | null>(null);
  const data = loaded?.wallet === addr ? (loaded.data ?? null) : null;
  const error = loaded?.wallet === addr ? (loaded.error ?? "") : "";

  useEffect(() => {
    if (!addr) return;
    let live = true;
    fetch(`/api/me?wallet=${addr}&n=${nonce}`, { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "Could not load your wallet");
        if (live) setLoaded({ wallet: addr, data: j });
      })
      .catch((e) => live && setLoaded({ wallet: addr, error: (e as Error).message }));
    return () => {
      live = false;
    };
  }, [addr, nonce]);

  if (!addr)
    return (
      <div className="panel flex flex-col items-center gap-3 py-16 text-center">
        <h1 className="text-xl font-semibold">My wallet</h1>
        <p className="text-sm text-zinc-400">Connect a Solana wallet (devnet) to see your strategies and paper runs.</p>
        <button className="btn" onClick={() => modal.setVisible(true)}>
          Connect wallet
        </button>
      </div>
    );

  const listed = data
    ? [...data.created, ...data.owned].filter((s) =>
        s.license ? s.license.sale !== null : s.owner === addr && (s.priceSol !== null || s.sale !== null),
      )
    : [];
  const counts: Record<Tab, number | undefined> = {
    created: data?.created.length,
    listed: data ? listed.length : undefined,
    runs: data?.runs.length,
    owned: data?.owned.length,
  };
  const tabs: [Tab, string][] = [
    ["created", "Created"],
    ["listed", "Listed"],
    ["runs", "Runs"],
    ["owned", "Purchased"],
  ];

  return (
    <div className="space-y-5">
      <div>
        <div className="label">My wallet · devnet</div>
        <h1 className="font-mono text-xl">{short(addr)}</h1>
      </div>
      <div className="flex items-end justify-between border-b border-zinc-800">
        <div className="flex gap-1">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`-mb-px border-b-2 px-3 py-2 text-sm ${tab === id ? "border-zinc-100 text-zinc-100" : "border-transparent text-zinc-500 hover:text-zinc-300"}`}
            >
              {label} {counts[id] !== undefined && <span className="font-mono text-zinc-500">{counts[id]}</span>}
            </button>
          ))}
        </div>
        <CoinGeckoAttribution className="pb-2" />
      </div>

      {error && <p className="text-rose-400">{error}</p>}
      {!data && !error && (
        <p className="text-zinc-500">Reading your NFTs from Solana devnet and backtesting on CoinGecko data…</p>
      )}

      {data && tab !== "runs" && (
        <StrategyTable
          rows={tab === "created" ? data.created : tab === "listed" ? listed : data.owned}
          wallet={addr}
          onChange={() => setNonce((n) => n + 1)}
          empty={
            tab === "listed" ? (
              "Nothing for sale. Sell licences of a strategy you hold, or resell an original or a licence."
            ) : tab === "created" ? (
              <>
                You have not published a strategy yet.{" "}
                <Link href="/create" className="underline">
                  Create one
                </Link>
                .
              </>
            ) : (
              <>
                No purchased strategies yet. Browse the{" "}
                <Link href="/market" className="underline">
                  marketplace
                </Link>
                .
              </>
            )
          }
        />
      )}

      {data &&
        tab === "runs" &&
        (data.runs.length ? (
          <div className="panel overflow-x-auto p-0">
            <table className="w-full min-w-[760px] text-sm">
              <thead className={TH}>
                <tr>
                  <th>Run</th>
                  <th>Strategy</th>
                  <th>Started</th>
                  <th className="text-right">PnL</th>
                  <th className="text-right">Win rate</th>
                  <th className="text-right">Max DD</th>
                  <th className="text-right">Trades</th>
                </tr>
              </thead>
              <tbody className="[&_td]:px-3 [&_td]:py-2.5">
                {data.runs.map((r) => (
                  <tr key={r.address} className="border-t border-zinc-800/70 first:border-t-0 hover:bg-zinc-900/60">
                    <td>
                      <div className="flex items-center gap-3">
                        <Thumb asset={r.strategyAddress} as="run" />
                        <Link href={`/r/${r.address}`} className="font-mono text-zinc-100 hover:underline">
                          {short(r.address)}
                        </Link>
                      </div>
                    </td>
                    <td>
                      <Link href={`/s/${r.strategyAddress}`} className="text-zinc-200 hover:underline">
                        {r.strategy?.name ?? short(r.strategyAddress)}
                      </Link>
                      <div className="text-xs text-zinc-500">
                        {r.mine ? "your strategy" : r.strategy ? `by ${short(r.strategy.creator)}` : "strategy not found"}
                        {r.market ? ` · ${r.market}` : ""}
                      </div>
                    </td>
                    <td className="text-zinc-400">{r.start ? new Date(r.start * 1000).toLocaleString() : "confirming…"}</td>
                    <MetricCells m={r.m} />
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-zinc-500">No paper runs yet. Open any strategy and start a run.</p>
        ))}
    </div>
  );
}

function StrategyTable({
  rows,
  wallet,
  empty,
  onChange,
}: {
  rows: Data["created"];
  wallet: string;
  empty: React.ReactNode;
  onChange: () => void;
}) {
  if (!rows.length) return <p className="text-zinc-500">{empty}</p>;
  return (
    <div className="panel overflow-x-auto p-0">
      <table className="w-full min-w-[760px] text-sm">
        <thead className={TH}>
          <tr>
            <th>Strategy</th>
            <th>Market</th>
            <th>Holder</th>
            <th className="text-right">Sale</th>
            <th className="text-right">Return</th>
            <th className="text-right">Win rate</th>
            <th className="text-right">Max DD</th>
            <th className="text-right">Trades</th>
          </tr>
        </thead>
        <tbody className="[&_td]:px-3 [&_td]:py-2.5">
          {rows.map((s) => (
            <tr
              key={s.license?.address ?? s.address}
              className="border-t border-zinc-800/70 first:border-t-0 hover:bg-zinc-900/60"
            >
              <td>
                <div className="flex items-center gap-3">
                  <Thumb asset={s.address} as={s.license ? "license" : undefined} />
                  <div>
                    <Link href={`/s/${s.address}`} className="font-medium text-zinc-100 hover:underline">
                      {s.name || templateById(s.template)!.title}
                    </Link>
                    <div className="text-xs text-zinc-500">
                      {templateById(s.template)!.title} ·{" "}
                      {s.private ? <span className="text-amber-400">private</span> : "public"}
                    </div>
                  </div>
                </div>
              </td>
              <td className="text-zinc-400">
                {s.market}
                <div className="text-xs text-zinc-500">{s.tf}</div>
              </td>
              <td className="text-zinc-400">
                {s.license ? `licence #${s.license.name.split("#").pop()}` : s.owner === wallet ? "you" : short(s.owner)}
              </td>
              <td className="text-right">
                {s.license ? (
                  <SellControl
                    asset={s.license.address}
                    owner={wallet}
                    salePriceSol={s.license.sale}
                    what="licence"
                    author={s.creator}
                    onDone={onChange}
                  />
                ) : (
                  <div className="flex flex-col items-end gap-1">
                    {s.priceSol !== null && (
                      <div className="text-xs text-zinc-400">
                        licence <span className="font-mono text-zinc-200">{fmtLicence(s.priceSol)}</span> · {s.sold}
                        {s.supply !== null ? `/${s.supply}` : ""} sold
                      </div>
                    )}
                    <LicenseTerms
                      asset={s.address}
                      owner={s.owner}
                      priceSol={s.priceSol}
                      supply={s.supply}
                      onDone={onChange}
                    />
                    <SellControl
                      asset={s.address}
                      owner={s.owner}
                      salePriceSol={s.sale}
                      what="original"
                      author={s.creator}
                      onDone={onChange}
                    />
                    {s.owner !== wallet && s.priceSol === null && <span className="text-xs text-zinc-500">—</span>}
                  </div>
                )}
              </td>
              <MetricCells m={s.m} />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
