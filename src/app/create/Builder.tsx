"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import type { PoolInfo } from "@/lib/pools";
import { encodeStrategy, isPoolAddress } from "@/lib/strategy/codec";
import { defaultParams, TEMPLATES, templateById } from "@/lib/strategy/templates";
import {
  PERIOD_LABEL,
  PERIODS,
  TF_SECONDS,
  TIMEFRAMES,
  type BacktestResult,
  type Candle,
  type CustomRules,
  type Strategy,
  type TemplateId,
  type Timeframe,
} from "@/lib/strategy/types";
import { defaultCustom } from "@/lib/strategy/custom";
import { fmtSol, MAX_PRICE_SOL, MAX_SUPPLY, mintFee, LISTING_FEE_PCT } from "@/lib/market/config";
import { CustomBuilder } from "./CustomBuilder";
import { TuneCard, type Tuned } from "./TuneCard";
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

/** Most candles one backtest loads (see pools.ts). */
const MAX_CANDLES = 9000;
const fits = (tf: Timeframe, days: number) => (days * 86400) / TF_SECONDS[tf] <= MAX_CANDLES;

export function Builder({
  major,
  trending,
  marketAuthority,
}: {
  major: PoolInfo[];
  trending: PoolInfo[];
  marketAuthority: string;
}) {
  const pools = useMemo(() => [...major, ...trending], [major, trending]);
  const router = useRouter();
  const wallet = useWallet();
  const [pool, setPool] = useState(pools[0]?.address ?? "");
  const [custom, setCustom] = useState("");
  const [template, setTemplate] = useState<TemplateId>("breakout");
  const [tf, setTf] = useState<Timeframe>("1h");
  const [days, setDays] = useState<number>(90);
  const [rules, setRules] = useState<CustomRules>(defaultCustom());
  const [priceSol, setPriceSol] = useState(0);
  const [supply, setSupply] = useState(10);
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
    () => ({
      v: 1,
      name,
      template,
      pool: poolAddr,
      tf,
      feePct,
      params,
      days,
      ...(template === "custom" ? { custom: rules } : {}),
    }),
    [name, template, poolAddr, tf, feePct, params, days, rules],
  );
  const code = isPoolAddress(poolAddr) && (template !== "custom" || rules.entry.length) ? encodeStrategy(strategy) : "";
  const fee = mintFee(strategy, priceSol);

  function pickDays(d: number) {
    setDays(d);
    // Keep the timeframe valid for the period: fall back to the finest one that fits.
    if (!fits(tf, d)) setTf(TIMEFRAMES.find((x) => fits(x, d)) ?? "1d");
    setSim(null);
  }

  function pickTemplate(id: TemplateId) {
    setTemplate(id);
    setParams(defaultParams(id));
    setSim(null);
  }

  async function runBacktest(c = code) {
    if (!c) return setError(isPoolAddress(poolAddr) ? "Add at least one entry condition." : "Enter a valid Solana pool address.");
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

  function apply(x: Tuned) {
    setTemplate(x.template);
    setTf(x.tf);
    setParams(x.params);
    void runBacktest(
      encodeStrategy({ v: 1, name, template: x.template, pool: poolAddr, tf: x.tf, feePct, params: x.params, days }),
    );
  }

  async function publish() {
    if (!wallet.connected) return setError("Connect a Solana wallet (devnet) to publish.");
    if (!name.trim()) return setError("Give your strategy a name.");
    setBusy("mint");
    setError("");
    try {
      const m = await mintStrategy(wallet, name, code, { isPrivate, feeSol: fee.totalSol, priceSol, supply, marketAuthority });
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
          <div className="text-sm font-medium text-zinc-200">Backtest period</div>
          <div className="grid grid-cols-5 gap-1">
            {PERIODS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => pickDays(d)}
                className={`rounded-md border px-1 py-1.5 text-xs ${d === days ? "border-zinc-300 bg-zinc-800/60 text-zinc-100" : "border-zinc-800 text-zinc-400 hover:border-zinc-600"}`}
              >
                {PERIOD_LABEL[d].replace(" days", "d").replace(" year", "y").replace(" years", "y")}
              </button>
            ))}
          </div>
          <p className="text-xs text-zinc-500">
            {sim && simCode === code && sim.result.to - sim.result.from < days * 86400 - TF_SECONDS[tf] * 3
              ? `CoinGecko has data for this pool since ${new Date(sim.result.from * 1000).toLocaleDateString("en-GB")}, so the test starts there.`
              : "Younger pools are tested from their first candle."}
          </p>
        </div>

        <TuneCard
          pool={poolAddr}
          feePct={feePct}
          days={days}
          marketAuthority={marketAuthority}
          disabled={!isPoolAddress(poolAddr) || busy !== ""}
          onApply={apply}
        />

        <div className="card space-y-2">
          <div className="text-sm font-medium text-zinc-200">2. Strategy type</div>
          <div className="grid grid-cols-2 gap-2">
            {TEMPLATES.map((x) => (
              <button
                key={x.id}
                onClick={() => pickTemplate(x.id)}
                className={`rounded-md border p-2 text-left text-sm ${x.id === template ? "border-zinc-300 bg-zinc-800/60 text-zinc-100" : "border-zinc-800 text-zinc-400 hover:border-zinc-600"}`}
              >
                <div>{x.title}</div>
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
                <option key={x} value={x} disabled={!fits(x, days)}>
                  {x}
                  {fits(x, days) ? "" : " (too many candles for this period)"}
                </option>
              ))}
            </select>
          </label>
          {template === "custom" && (
            <CustomBuilder
              rules={rules}
              onChange={(c) => {
                setRules(c);
                setSim(null);
              }}
            />
          )}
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
            <input
              type="range"
              className="w-full accent-zinc-200"
              min={0}
              max={3}
              step={0.05}
              value={feePct}
              onChange={(e) => setFeePct(Number(e.target.value))}
            />
          </label>
          <button className="btn w-full" onClick={() => runBacktest()} disabled={busy !== ""}>
            {busy === "test" ? "Backtesting…" : "Backtest on CoinGecko data"}
          </button>
        </div>

        <div className="card space-y-2">
          <div className="text-sm font-medium text-zinc-200">4. Publish as NFT</div>
          <input
            className="input"
            maxLength={24}
            placeholder="Strategy name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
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
          <label className="block text-xs">
            <div className="flex justify-between">
              <span>Licence price on the marketplace</span>
              <span className="text-zinc-500">0 = not for sale</span>
            </div>
            <div className="mt-1 flex items-center gap-2">
              <input
                type="number"
                min={0}
                max={MAX_PRICE_SOL}
                step={0.05}
                className="input font-mono"
                value={priceSol}
                onChange={(e) => setPriceSol(Math.min(MAX_PRICE_SOL, Math.max(0, Number(e.target.value) || 0)))}
              />
              <span className="text-sm text-zinc-400">SOL</span>
            </div>
          </label>
          {priceSol > 0 && (
            <label className="block text-xs">
              <div className="flex justify-between">
                <span>Licences for sale</span>
                <span className="text-zinc-500">0 = unlimited</span>
              </div>
              <input
                type="number"
                min={0}
                max={MAX_SUPPLY}
                step={1}
                className="input mt-1 font-mono"
                value={supply}
                onChange={(e) => setSupply(Math.min(MAX_SUPPLY, Math.max(0, Math.floor(Number(e.target.value) || 0))))}
              />
              <p className="mt-1 text-[11px] text-zinc-500">
                You keep the strategy NFT. Each buyer mints a licence and pays you directly; private rules unlock for licence
                holders.
              </p>
            </label>
          )}
          <div className="space-y-0.5 rounded-md border border-zinc-800 px-3 py-2 font-mono text-xs text-zinc-400">
            <div className="flex justify-between">
              <span>
                Data fee · {fee.candles.toLocaleString("en-US")} candles{template === "custom" ? " + rules" : ""}
              </span>
              <span>{fmtSol(fee.dataSol)}</span>
            </div>
            {priceSol > 0 && (
              <div className="flex justify-between">
                <span>Listing fee · {LISTING_FEE_PCT}% of price</span>
                <span>{fmtSol(fee.listingSol)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-zinc-800 pt-0.5 text-zinc-200">
              <span>Mint fee</span>
              <span>{fmtSol(fee.totalSol)}</span>
            </div>
          </div>
          <button className="btn w-full" onClick={publish} disabled={busy !== "" || !sim || simCode !== code}>
            {busy === "mint"
              ? "Confirm in your wallet…"
              : priceSol > 0
                ? `Mint and sell licences at ${fmtSol(priceSol)}`
                : "Mint strategy NFT (devnet)"}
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
          market={
            sim && simCode === code
              ? `${sim.pool.name} on ${sim.pool.dex}`
              : (pools.find((x) => x.address === poolAddr)?.name ?? "Custom pool")
          }
        />
        {sim ? (
          <>
            <div className="card flex flex-wrap items-center gap-x-6 gap-y-1">
              <div className="font-medium">{sim.pool.name}</div>
              <div className="text-sm text-zinc-400">{sim.pool.dex}</div>
              <div className="font-mono text-sm">{fmtPrice(sim.pool.priceUsd)}</div>
              <div className="text-sm text-zinc-400">liquidity {fmtUsd(sim.pool.liquidityUsd)}</div>
              <div className="text-sm text-zinc-400">
                {new Date(sim.result.from * 1000).toLocaleDateString()} – {new Date(sim.result.to * 1000).toLocaleDateString()} ·{" "}
                {sim.result.bars} bars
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
