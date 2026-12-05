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
import { CoinGeckoAttribution } from "@/components/CoinGeckoAttribution";

interface Sim {
  pool: PoolInfo;
  candles: Candle[];
  result: BacktestResult;
}

export function Builder({ pools }: { pools: PoolInfo[] }) {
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
  const [busy, setBusy] = useState<"" | "test" | "mint">("");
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

  async function runBacktest() {
    if (!code) return setError("Enter a valid Solana pool address.");
    setBusy("test");
    setError("");
    try {
      const r = await fetch(`/api/backtest?code=${code}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Backtest failed");
      setSim(j);
      setSimCode(code);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function publish() {
    if (!wallet.connected) return setError("Connect a Solana wallet (devnet) to publish.");
    if (!name.trim()) return setError("Give your slime a name.");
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
          <div className="text-sm font-semibold">1. Pool</div>
          <select className="input" value={pool} onChange={(e) => (setPool(e.target.value), setCustom(""), setSim(null))}>
            {pools.map((p) => (
              <option key={p.address} value={p.address}>
                {p.name} · {p.dex} · vol {fmtUsd(p.volume24h)}
              </option>
            ))}
          </select>
          <input
            className="input font-mono text-xs"
            placeholder="…or paste any Solana pool address"
            value={custom}
            onChange={(e) => (setCustom(e.target.value), setSim(null))}
          />
          <div className="flex justify-between text-xs opacity-60">
            <span>Trending Solana pools right now.</span>
            <CoinGeckoAttribution />
          </div>
        </div>

        <div className="card space-y-2">
          <div className="text-sm font-semibold">2. Slime</div>
          <div className="grid grid-cols-2 gap-2">
            {TEMPLATES.map((x) => (
              <button
                key={x.id}
                onClick={() => pickTemplate(x.id)}
                className={`rounded-lg border p-2 text-left text-sm ${x.id === template ? "border-violet-400 bg-violet-500/10" : "border-white/10"}`}
              >
                <div>
                  {x.emoji} {x.title}
                </div>
              </button>
            ))}
          </div>
          <p className="text-xs opacity-70">{t.summary}</p>
        </div>

        <div className="card space-y-3">
          <div className="text-sm font-semibold">3. Rules</div>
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
                className="w-full accent-violet-400"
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
            <input type="range" className="w-full accent-violet-400" min={0} max={3} step={0.05} value={feePct} onChange={(e) => setFeePct(Number(e.target.value))} />
          </label>
          <button className="btn w-full" onClick={runBacktest} disabled={busy !== ""}>
            {busy === "test" ? "Backtesting…" : "Backtest on CoinGecko data"}
          </button>
        </div>

        <div className="card space-y-2">
          <div className="text-sm font-semibold">4. Publish as NFT</div>
          <input className="input" maxLength={24} placeholder="Name your slime" value={name} onChange={(e) => setName(e.target.value)} />
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                [false, "🌐 Public", "Rules on-chain, anyone can copy them."],
                [true, "🔒 Private", "Only a hash of the rules on-chain. You can reveal them."],
              ] as const
            ).map(([v, title, hint]) => (
              <button
                key={title}
                type="button"
                onClick={() => setIsPrivate(v)}
                className={`rounded-lg border p-2 text-left ${isPrivate === v ? "border-violet-400 bg-violet-500/10" : "border-white/10"}`}
              >
                <div className="text-sm">{title}</div>
                <div className="text-[11px] opacity-60">{hint}</div>
              </button>
            ))}
          </div>
          <button className="btn w-full" onClick={publish} disabled={busy !== "" || !sim || simCode !== code}>
            {busy === "mint" ? "Confirm in your wallet…" : "Mint strategy NFT (devnet)"}
          </button>
          <p className="text-xs opacity-60">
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
        {sim ? (
          <>
            <div className="card flex flex-wrap items-center gap-x-6 gap-y-1">
              <div className="font-semibold">{sim.pool.name}</div>
              <div className="text-sm opacity-70">{sim.pool.dex}</div>
              <div className="font-mono text-sm">{fmtPrice(sim.pool.priceUsd)}</div>
              <div className="text-sm opacity-70">liquidity {fmtUsd(sim.pool.liquidityUsd)}</div>
              <div className="text-sm opacity-70">
                {new Date(sim.result.from * 1000).toLocaleDateString()} – {new Date(sim.result.to * 1000).toLocaleDateString()} · {sim.result.bars} bars
              </div>
            </div>
            <StatCard r={sim.result} label="Backtest on CoinGecko candles" />
            <div className="card">
              <PriceChart candles={sim.candles} trades={sim.result.trades} equity={sim.result.equity} />
              <div className="mt-2 flex justify-between text-xs opacity-60">
                <span>Candles: price in USD. Purple line: strategy equity from $1,000.</span>
                <CoinGeckoAttribution />
              </div>
            </div>
            <TradeList trades={sim.result.trades} />
          </>
        ) : (
          <div className="card flex h-[440px] items-center justify-center text-center opacity-60">
            Pick a pool and a slime, then run a backtest.
            <br />
            Candles come from the CoinGecko onchain OHLCV API.
          </div>
        )}
      </div>
    </div>
  );
}

