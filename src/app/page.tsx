import Link from "next/link";
import { Suspense } from "react";
import { listRuns, listStrategies } from "@/lib/solana/registry";
import { simulate } from "@/lib/simulate";
import { templateById } from "@/lib/strategy/templates";
import { HeroOrbit } from "./HeroOrbit";
import { HIDDEN_STRATEGIES } from "@/lib/solana/config";
import { LeaderboardView, type BoardRow } from "./LeaderboardView";
import { scoreOf } from "@/lib/strategy/score";

const ROADMAP = [
  {
    title: "StratMint Terminal",
    tag: "next",
    text: "Run a strategy you hold a licence for with real funds: the terminal reads the licence NFT, follows the same rules as the paper run and trades through Jupiter from your own wallet.",
  },
  {
    title: "Mainnet + royalties",
    tag: "planned",
    text: "Strategies and licences on mainnet with the Core Royalties plugin, so they also trade on OpenSea, Magic Eden and Tensor with the author's royalty.",
  },
  {
    title: "Signals API",
    tag: "planned",
    text: "Licence holders receive a strategy's signals over an authenticated API for their own bot or site.",
  },
  {
    title: "Pay-per-call data",
    tag: "research",
    text: "An agent that buys CoinGecko API calls per backtest with USDC over x402, funded by mint fees.",
  },
];

export default function Home() {
  return (
    <div className="space-y-8">
      <section className="panel grid items-center gap-8 overflow-hidden px-6 py-10 md:grid-cols-[1.15fr_1fr] md:px-10">
        <div className="space-y-5 font-mono">
          <h1 className="space-y-2 text-2xl font-semibold tracking-tight text-zinc-100 sm:text-3xl">
            <span className="block">
              <span className="text-[#9945FF]">~$</span> Proof of <span className="sm-grad">strategy.</span>
            </span>
            <span className="block pl-8 text-zinc-300">Trading strategies as NFTs</span>
            <span className="block pl-8 text-zinc-300">Backtested on CoinGecko data</span>
            <span className="block pl-8">
              Licences. Resale. <span className="sm-grad">Royalties.</span>
            </span>
          </h1>
          <p className="max-w-xl pl-8 font-sans text-sm text-zinc-400">
            Every strategy is a Metaplex Core NFT for a Solana pool. Publish the rules openly or seal them behind an on-chain
            commitment, sell licences (or give them away), and let anyone start a paper run tracked from its mint block.
          </p>
          <div className="flex flex-wrap gap-3 pl-8 font-sans">
            <Link href="/create" className="btn">
              Create a strategy
            </Link>
            <Link href="/market" className="btn-ghost">
              Browse marketplace &gt;
            </Link>
          </div>
        </div>
        <HeroOrbit />
      </section>
      <section id="leaderboard" className="space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-lg font-medium">Leaderboard</h2>
        </div>
        <Suspense fallback={<p className="text-zinc-500">Reading strategies from Solana devnet…</p>}>
          <Leaderboard />
        </Suspense>
        <p className="text-xs text-zinc-500">
          Backtest of up to 1000 candles, $1,000 paper capital. Ranked by a score of win rate, return, edge over buy &amp;
          hold and max drawdown; strategies with fewer than 3 closed trades are listed last.
        </p>
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-medium">What&apos;s next</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {ROADMAP.map((x) => (
            <div key={x.title} className="panel space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-zinc-100">{x.title}</span>
                <span className="rounded border border-zinc-700 px-1.5 py-px font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                  {x.tag}
                </span>
              </div>
              <p className="text-sm text-zinc-400">{x.text}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

async function Leaderboard() {
  let strategies, runs;
  try {
    [strategies, runs] = await Promise.all([listStrategies(), listRuns()]);
    strategies = strategies.filter((s) => !HIDDEN_STRATEGIES.has(s.address));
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

  const board: BoardRow[] = rows.map(({ s, sim, score }, i) => {
    const t = templateById(s.strategy.template)!;
    const r = sim?.result;
    return {
      rank: score?.ranked ? i + 1 : null,
      address: s.address,
      name: s.strategy.name || t.title,
      template: t.id,
      templateTitle: t.title,
      private: s.private,
      pool: sim?.pool.name ?? `${s.strategy.pool.slice(0, 8)}…`,
      dex: sim?.pool.dex ?? "",
      tf: s.strategy.tf,
      m:
        r && score
          ? {
              returnPct: r.returnPct,
              aprPct: score.aprPct,
              winRatePct: r.winRatePct,
              maxDrawdownPct: r.maxDrawdownPct,
              vsHoldPct: score.vsHoldPct,
              closedTrades: r.closedTrades,
            }
          : null,
      runs: runs.filter((x) => x.strategyAddress === s.address).length,
      priceSol: s.listing?.priceSol ?? null,
    };
  });
  return <LeaderboardView rows={board} />;
}
