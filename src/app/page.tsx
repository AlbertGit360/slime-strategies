import Link from "next/link";
import { Suspense } from "react";
import { listRuns, listStrategies } from "@/lib/solana/registry";
import { simulate } from "@/lib/simulate";
import { templateById } from "@/lib/strategy/templates";
import { CoinGeckoAttribution } from "@/components/CoinGeckoAttribution";
import { fmtApr, signed, tone } from "@/components/StatCard";
import { scoreOf } from "@/lib/strategy/score";

export default function Home() {
  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h1 className="text-3xl font-semibold tracking-tight">
          A marketplace of trading strategies with verifiable track records.
        </h1>
        <p className="max-w-2xl text-zinc-400">
          Every strategy is a Metaplex Core NFT for a long-tail Solana pool, backtested on CoinGecko onchain candles. Publish
          the rules openly or keep them private behind an on-chain commitment, and let anyone start a paper-trading run that
          is tracked from the block it was minted in.
        </p>
        <div className="flex gap-3">
          <Link href="/create" className="btn">
            Create a strategy
          </Link>
          <Link href="/market" className="btn-ghost">
            Browse marketplace
          </Link>
        </div>
      </section>
      <section id="leaderboard" className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-medium">Leaderboard</h2>
          <CoinGeckoAttribution />
        </div>
        <Suspense fallback={<p className="text-zinc-500">Reading strategies from Solana devnet…</p>}>
          <Leaderboard />
        </Suspense>
        <p className="text-xs text-zinc-500">
          Backtest of up to 1000 candles, $1,000 paper capital. Ranked by a score of win rate, return, edge over buy &amp;
          hold and max drawdown; strategies with fewer than 3 closed trades are listed last.
        </p>
      </section>
    </div>
  );
}

async function Leaderboard() {
  let strategies, runs;
  try {
    [strategies, runs] = await Promise.all([listStrategies(), listRuns()]);
  } catch {
    return <p className="text-rose-400">Could not reach Solana devnet. Try again in a moment.</p>;
  }
  if (!strategies.length)
    return (
      <p className="text-zinc-400">
        No strategies yet.{" "}
        <Link href="/create" className="underline">
          Publish the first one.
        </Link>
      </p>
    );
  const rows = await Promise.all(
    strategies.slice(0, 30).map(async (s) => {
      try {
        const sim = await simulate(s.strategy);
        return { s, sim, score: scoreOf(sim.result) };
      } catch {
        return { s, sim: null, score: null };
      }
    }),
  );
  const pts = (x: (typeof rows)[number]) => x.score?.points ?? -2e9;
  rows.sort((a, b) => pts(b) - pts(a) || (b.sim?.result.returnPct ?? 0) - (a.sim?.result.returnPct ?? 0));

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
          {rows.map(({ s, sim, score }, i) => {
            const t = templateById(s.strategy.template)!;
            const r = sim?.result;
            const nRuns = runs.filter((x) => x.strategyAddress === s.address).length;
            const href = `/s/${s.address}`;
            return (
              <tr key={s.address} className="border-t border-zinc-800/70 first:border-t-0 hover:bg-zinc-900/60">
                <td className="font-mono text-zinc-500">{score?.ranked ? i + 1 : "–"}</td>
                <td>
                  <div className="flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/api/img/a/${s.address}.svg`}
                      alt=""
                      width={40}
                      height={40}
                      className="rounded border border-zinc-800"
                    />
                    <div>
                      <Link href={href} className="font-medium text-zinc-100 hover:underline">
                        {s.strategy.name || t.title}
                      </Link>
                      <div className="text-xs text-zinc-500">
                        {t.title} · {s.private ? <span className="text-amber-400">private</span> : "public"}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="text-zinc-400">
                  {sim?.pool.name ?? `${s.strategy.pool.slice(0, 8)}…`}
                  <div className="text-xs text-zinc-500">
                    {sim?.pool.dex ? `${sim.pool.dex} · ` : ""}
                    {s.strategy.tf}
                  </div>
                </td>
                {r && score ? (
                  <>
                    <td className={`text-right font-mono tabular-nums ${tone(r.returnPct)}`}>{signed(r.returnPct)}</td>
                    <td className={`text-right font-mono tabular-nums ${tone(score.aprPct ?? 0)}`}>
                      {fmtApr(score.aprPct)}
                    </td>
                    <td className="text-right font-mono tabular-nums">
                      {r.winRatePct === null ? "—" : `${r.winRatePct.toFixed(0)}%`}
                    </td>
                    <td className="text-right font-mono tabular-nums text-zinc-400">-{r.maxDrawdownPct.toFixed(1)}%</td>
                    <td className={`text-right font-mono tabular-nums ${tone(score.vsHoldPct)}`}>
                      {signed(score.vsHoldPct)}
                    </td>
                    <td className="text-right font-mono tabular-nums text-zinc-400">{r.closedTrades}</td>
                  </>
                ) : (
                  <td colSpan={6} className="text-right text-zinc-500">
                    No CoinGecko data for this pool
                  </td>
                )}
                <td className="text-right font-mono tabular-nums text-zinc-400">{nRuns}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
