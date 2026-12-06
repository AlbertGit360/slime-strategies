"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import type { PoolInfo } from "@/lib/pools";
import { encodeStrategy, isPoolAddress } from "@/lib/strategy/codec";
import { defaultParams, TEMPLATES, templateById } from "@/lib/strategy/templates";
import { TIMEFRAMES, type BacktestResult, type Candle, type Strategy, type TemplateId, type Timeframe } from "@/lib/strategy/types";
import { friendly, mintStrategy } from "@/lib/solana/mint";
import { TradeList } from "@/components/TradeList";
import { PriceChart } from "@/components/PriceChart";
import { fmtPrice, fmtUsd } from "@/components/Stats";
import { StatCard } from "@/components/StatCard";
import { StrategyRules } from "@/components/StrategyRules";
import { CoinGeckoAttribution } from "@/components/CoinGeckoAttribution";

interface Sim {
  pool: PoolInfo;
  candles: Candle[];
  result: BacktestResult;
}

interface Tuned {
  template: TemplateId;
  tf: Timeframe;
  params: Record<string, number>;
  returnPct: number;
  holdPct: number;
  winRatePct: number | null;
  maxDrawdownPct: number;
  closedTrades: number;
  aprPct: number | null;
  days: number;
}

const pct = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(1)}%`;

export function Builder({ major, trending }: { major: PoolInfo[]; trending: PoolInfo[] }) {
  const pools = useMemo(() => [...major, ...trending], [major, trending]);
  const router = useRouter();
  const wallet = useWallet();
  const [pool, setPool] = useState(pools[0]?.address ?? "");
  const [custom, setCustom] = useState("");
  const [template, setTemplate] = useState<TemplateId>("breakout");
  const [tf, setTf] = useState<Timeframe>("1h");
  const [feePct, setFeePct] = useState(0.5);
  const [params, setParams] = useState<Record<string, number>>(defaultParams("breakout"));
  const [name, setName] = useState("");
  const [isPrivate, setIsPrivate] = useState(false);
  const [sim, setSim] = useState<Sim | null>(null);
  const [simCode, setSimCode] = useState("");
  const [busy, setBusy] = useState<"" | "test" | "mint" | "tune">("");
  const [tuned, setTuned] = useState<{ pool: string; tested: number; results: Tuned[] } | null>(null);
  const [error, setError] = useState("");

  const t = templateById(template)!;
  const poolAddr = custom.trim() || pool;
  const strategy: Strategy = useMemo(
    () => ({ v: 1, name, template, pool: poolAddr, tf, feePct, params }),
    [name, template, poolAddr, tf, feePct, params],
  );
  const code = isPoolAddress(poolAddr) ? encodeStrategy(strategy) : "";

  function pickTemplate(id: TemplateId) {
    setTemplate(id);
    setParams(defaultParams(id));
    setSim(null);
  }

  async function runBacktest(c = code) {
    if (!c) return setError("Enter a valid Solana pool address.");
    setBusy("test");
    setError("");
    try {
      const r = await fetch(`/api/backtest?code=${c}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Backtest failed");
      setSim(j);
      setSimCode(c);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function findBest() {
    if (!isPoolAddress(poolAddr)) return setError("Enter a valid Solana pool address.");
    setBusy("tune");
    setError("");
    setTuned(null);
    try {
      const r = await fetch(`/api/tune?pool=${poolAddr}&fee=${feePct}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Search failed");
      setTuned({ pool: poolAddr, tested: j.tested, results: j.results });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  function apply(x: Tuned) {
    setTemplate(x.template);
    setTf(x.tf);
    setParams(x.params);
    void runBacktest(encodeStrategy({ v: 1, name, template: x.template, pool: poolAddr, tf: x.tf, feePct, params: x.params }));
  }

  async function publish() {
    if (!wallet.connected) return setError("Connect a Solana wallet (devnet) to publish.");
    if (!name.trim()) return setError("Give your strategy a name.");
    setBusy("mint");
    setError("");
    try {
      const m = await mintStrategy(wallet, name, code, isPrivate);
      router.push(`/s/${m.asset}?tx=${m.signature}`);
    } catch (e) {
      setError(friendly(e));
      setBusy("");
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
      <div className="space-y-4">
        <div className="card space-y-2">
          <div className="text-sm font-medium text-zinc-200">1. Pool</div>
          <select className="input" value={pool} onChange={(e) => (setPool(e.target.value), setCustom(""), setSim(null))}>
            {(
              [
                ["Major pools · by liquidity", major],
                ["Trending long tail · liquidity over $150K", trending],
              ] as const
            ).map(([label, list]) =>
              list.length ? (
                <optgroup key={label} label={label}>
                  {list.map((p) => (
                    <option key={p.address} value={p.address}>
                      {p.name} · {p.dex} · liq {fmtUsd(p.liquidityUsd)} · vol {fmtUsd(p.volume24h)}
                    </option>
                  ))}
                </optgroup>
              ) : null,
            )}
          </select>
          <input
            className="input font-mono text-xs"
            placeholder="…or paste any Solana pool address"
            value={custom}
            onChange={(e) => (setCustom(e.target.value), setSim(null))}
          />
          <div className="flex justify-between text-xs text-zinc-500">
            <span>Major and trending Solana pools.</span>
            <CoinGeckoAttribution />
          </div>
        </div>

        <div className="card space-y-2">
          <div className="flex items-center justify-between">
            <div className="text-sm font-medium text-zinc-200">Find best settings</div>
            <button className="btn-ghost px-3 py-1 text-xs" onClick={findBest} disabled={busy !== ""}>
              {busy === "tune" ? "Searching…" : "Search"}
            </button>
          </div>
          <p className="text-xs text-zinc-500">
            Tests every strategy type on all timeframes of this pool (about 900 settings) on CoinGecko candles and lists the best.
            Past results only, not a forecast.
          </p>
          {tuned && tuned.pool === poolAddr && (
            <div className="space-y-1.5">
              {tuned.results.length ? (
                tuned.results.map((x, i) => (
                  <button
                    key={i}
                    onClick={() => apply(x)}
                    disabled={busy !== ""}
                    className="flex w-full items-center justify-between rounded-md border border-zinc-800 px-2.5 py-1.5 text-left text-xs hover:border-zinc-500"
                  >
                    <span>
                      <span className="text-zinc-200">{templateById(x.template)!.title}</span> <span className="text-zinc-500">· {x.tf}</span>
                      <br />
                      <span className="text-zinc-500">
                        win {x.winRatePct?.toFixed(0) ?? "—"}% · DD -{x.maxDrawdownPct.toFixed(0)}% · {x.closedTrades} trades
                      </span>
                    </span>
                    <span className="text-right font-mono">
                      <span className={x.returnPct >= 0 ? "text-emerald-400" : "text-rose-400"}>{pct(x.returnPct)}</span>
                      <br />
                      <span className="text-zinc-500">hold {pct(x.holdPct)}</span>
                    </span>
                  </button>
                ))
              ) : (
                <p className="text-xs text-zinc-500">No setting made 3+ closed trades on this pool.</p>
              )}
              <p className="text-[11px] text-zinc-500">{tuned.tested} settings tested. Click one to apply it and backtest.</p>
            </div>
          )}
        </div>

        <div className="card space-y-2">
          <div className="text-sm font-medium text-zinc-200">2. Strategy type</div>
          <div className="grid grid-cols-2 gap-2">
            {TEMPLATES.map((x) => (
              <button
                key={x.id}
                onClick={() => pickTemplate(x.id)}
                className={`rounded-md border p-2 text-left text-sm ${x.id === template ? "border-zinc-300 bg-zinc-800/60 text-zinc-100" : "border-zinc-800 text-zinc-400 hover:border-zinc-600"}`}
              >
                <div>
                  {x.title}
                </div>
              </button>
            ))}
          </div>
          <p className="text-xs text-zinc-400">{t.summary}</p>
        </div>

        <div className="card space-y-3">
          <div className="text-sm font-medium text-zinc-200">3. Rules</div>
          <label className="block text-xs">
            Timeframe
            <select className="input mt-1" value={tf} onChange={(e) => (setTf(e.target.value as Timeframe), setSim(null))}>
              {TIMEFRAMES.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          {t.params.map((p) => (
            <label key={p.key} className="block text-xs">
              <div className="flex justify-between">
                <span>{p.label}</span>
                <span className="font-mono">{params[p.key]}</span>
              </div>
              <input
                type="range"
                className="w-full accent-zinc-200"
                min={p.min}
                max={p.max}
                step={p.step}
                value={params[p.key]}
                onChange={(e) => setParams({ ...params, [p.key]: Number(e.target.value) })}
              />
            </label>
          ))}
          <label className="block text-xs">
            <div className="flex justify-between">
              <span>Fee + slippage per trade %</span>
              <span className="font-mono">{feePct}</span>
            </div>
            <input type="range" className="w-full accent-zinc-200" min={0} max={3} step={0.05} value={feePct} onChange={(e) => setFeePct(Number(e.target.value))} />
          </label>
          <button className="btn w-full" onClick={() => runBacktest()} disabled={busy !== ""}>
            {busy === "test" ? "Backtesting…" : "Backtest on CoinGecko data"}
          </button>
        </div>

        <div className="card space-y-2">
          <div className="text-sm font-medium text-zinc-200">4. Publish as NFT</div>
          <input className="input" maxLength={24} placeholder="Strategy name" value={name} onChange={(e) => setName(e.target.value)} />
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                [false, "Public", "Rules on-chain, anyone can copy them."],
                [true, "Private", "Only a hash of the rules on-chain. You can reveal them."],
              ] as const
            ).map(([v, title, hint]) => (
              <button
                key={title}
                type="button"
                onClick={() => setIsPrivate(v)}
                className={`rounded-md border p-2 text-left ${isPrivate === v ? "border-zinc-300 bg-zinc-800/60" : "border-zinc-800 hover:border-zinc-600"}`}
              >
                <div className="text-sm">{title}</div>
                <div className="text-[11px] text-zinc-500">{hint}</div>
              </button>
            ))}
          </div>
          <button className="btn w-full" onClick={publish} disabled={busy !== "" || !sim || simCode !== code}>
            {busy === "mint" ? "Confirm in your wallet…" : "Mint strategy NFT (devnet)"}
          </button>
          <p className="text-xs text-zinc-500">
            {sim && simCode === code
              ? isPrivate
                ? "Mints a Metaplex Core NFT on Solana devnet with a sha256 commitment to the rules. The rules are sealed; the backtest and every run stay public, so the track record is verifiable without giving the strategy away."
                : "Mints a Metaplex Core NFT on Solana devnet. The rules are stored in its metadata URI."
              : "Run a backtest of the current rules first."}
          </p>
        </div>
        {error && <p className="text-sm text-rose-400">{error}</p>}
      </div>

      <div className="space-y-4">
        <StrategyRules
          s={strategy}
          market={sim && simCode === code ? `${sim.pool.name} on ${sim.pool.dex}` : (pools.find((x) => x.address === poolAddr)?.name ?? "Custom pool")}
        />
        {sim ? (
          <>
            <div className="card flex flex-wrap items-center gap-x-6 gap-y-1">
              <div className="font-medium">{sim.pool.name}</div>
              <div className="text-sm text-zinc-400">{sim.pool.dex}</div>
              <div className="font-mono text-sm">{fmtPrice(sim.pool.priceUsd)}</div>
              <div className="text-sm text-zinc-400">liquidity {fmtUsd(sim.pool.liquidityUsd)}</div>
              <div className="text-sm text-zinc-400">
                {new Date(sim.result.from * 1000).toLocaleDateString()} – {new Date(sim.result.to * 1000).toLocaleDateString()} · {sim.result.bars} bars
              </div>
            </div>
            <StatCard r={sim.result} label="Backtest" />
            <div className="card">
              <PriceChart candles={sim.candles} trades={sim.result.trades} equity={sim.result.equity} />
              <div className="mt-2 flex justify-between text-xs text-zinc-500">
                <span>Candles: price in USD. Lower pane: strategy equity from $1,000.</span>
                <CoinGeckoAttribution />
              </div>
            </div>
            <TradeList trades={sim.result.trades} />
          </>
        ) : (
          <div className="card flex h-[300px] items-center justify-center text-center text-zinc-500">
            Pick a pool and a strategy type, then run a backtest.
            <br />
            Candles come from the CoinGecko onchain OHLCV API.
          </div>
        )}
      </div>
    </div>
  );
}

