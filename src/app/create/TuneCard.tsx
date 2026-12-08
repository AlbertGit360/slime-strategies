"use client";

import { useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { templateById } from "@/lib/strategy/templates";
import { proMessage } from "@/lib/strategy/reveal";
import { friendly, mintPass } from "@/lib/solana/mint";
import { FREE_SEARCHES_PER_DAY, PASS_PRICE_SOL, fmtSol } from "@/lib/market/config";
import type { TemplateId, Timeframe } from "@/lib/strategy/types";

export interface Tuned {
  template: TemplateId;
  from: number;
  tf: Timeframe;
  params: Record<string, number>;
  returnPct: number;
  holdPct: number;
  winRatePct: number | null;
  maxDrawdownPct: number;
  closedTrades: number;
  aprPct: number | null;
  days: number;
  splitAt: number;
  fit: Leg;
  test: Leg;
  lossExit: boolean;
}

interface Leg {
  returnPct: number;
  holdPct: number;
  winRatePct: number | null;
  maxDrawdownPct: number;
  closedTrades: number;
}

const pct = (n: number) => `${n > 0 ? "+" : ""}${n.toFixed(1)}%`;
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));

export function TuneCard({
  pool,
  feePct,
  days,
  marketAuthority,
  disabled,
  onApply,
}: {
  pool: string;
  feePct: number;
  days: number;
  marketAuthority: string;
  disabled: boolean;
  onApply: (x: Tuned) => void;
}) {
  const wallet = useWallet();
  const modal = useWalletModal();
  const [access, setAccess] = useState<{ pro: boolean; wallet: string | null; freeLeft: number } | null>(null);
  const [busy, setBusy] = useState<"" | "search" | "pass" | "unlock">("");
  const [error, setError] = useState("");
  const [tuned, setTuned] = useState<{ key: string; tested: number; results: Tuned[]; hidden: number } | null>(null);
  const key = `${pool}|${days}|${feePct}`;
  const me = wallet.publicKey?.toBase58() ?? "";
  // A Pro session belongs to the wallet that signed it: switching to another wallet in the browser
  // drops back to the free plan until that wallet unlocks with its own pass.
  const pro = !!access?.pro && access.wallet === me;
  const otherPro = !!access?.pro && !pro ? access.wallet : null;

  const refresh = () =>
    fetch("/api/pro")
      .then((r) => r.json())
      .then((j) => setAccess({ pro: !!j.pro, wallet: j.wallet ?? null, freeLeft: j.freeLeft ?? 0 }))
      .catch(() => {});
  useEffect(() => {
    void refresh();
  }, []);

  async function search() {
    setBusy("search");
    setError("");
    try {
      const r = await fetch(`/api/tune?pool=${pool}&fee=${feePct}&days=${days}&wallet=${me}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Search failed");
      setTuned({ key, tested: j.tested, results: j.results, hidden: j.hidden ?? 0 });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy("");
      void refresh();
    }
  }

  async function unlock(afterMint = false) {
    if (!wallet.publicKey) return modal.setVisible(true);
    if (!wallet.signMessage) return setError("This wallet cannot sign messages.");
    setBusy("unlock");
    setError("");
    try {
      const w = wallet.publicKey.toBase58();
      // A freshly minted pass needs a moment before the RPC returns its transaction.
      if (afterMint) await new Promise((r) => setTimeout(r, 4000));
      const time = Math.floor(Date.now() / 1000);
      const sig = await wallet.signMessage(new TextEncoder().encode(proMessage(w, time)));
      const r = await fetch("/api/pro", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ wallet: w, time, signature: b64(sig) }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Could not start a Pro session");
      await refresh();
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy("");
    }
  }

  async function buyPass() {
    if (!wallet.connected) return modal.setVisible(true);
    setBusy("pass");
    setError("");
    try {
      await mintPass(wallet, marketAuthority);
      setBusy("");
      await unlock(true);
    } catch (e) {
      setError(friendly(e));
      setBusy("");
    }
  }

  const shown = tuned?.key === key ? tuned : null;
  const limitReached = access && !pro && access.freeLeft <= 0;

  return (
    <div className="card space-y-2">
      <div className="flex items-center justify-between">
        <div className="text-sm font-medium text-zinc-200">
          Find best settings{" "}
          {pro ? (
            <span className="ml-1 rounded border border-emerald-700/60 px-1.5 py-px text-[10px] uppercase tracking-wider text-emerald-400">
              Pro
            </span>
          ) : (
            <span className="ml-1 text-[11px] font-normal text-zinc-500">
              free · {access ? `${access.freeLeft}/${FREE_SEARCHES_PER_DAY} left today` : "…"}
            </span>
          )}
        </div>
        <button
          className="btn-ghost px-3 py-1 text-xs"
          onClick={search}
          disabled={disabled || busy !== "" || !!limitReached}
        >
          {busy === "search" ? "Searching…" : "Search"}
        </button>
      </div>
      <p className="text-xs text-zinc-500">
        Tests every strategy type on each timeframe (up to ~1,100 settings) on CoinGecko candles. Settings are picked on the
        first ⅔ of the period (fit) and ranked by the last ⅓, which the pick never saw (test). Past results, not a forecast.
      </p>

      {shown && (
        <div className="space-y-1.5">
          {shown.results.length ? (
            shown.results.map((x, i) => (
              <button
                key={i}
                onClick={() => onApply(x)}
                disabled={disabled || busy !== ""}
                className="flex w-full items-center justify-between gap-2 rounded-md border border-zinc-800 px-2.5 py-1.5 text-left text-xs hover:border-zinc-500"
              >
                <span className="min-w-0">
                  <span className="text-zinc-200">{templateById(x.template)!.title}</span>{" "}
                  <span className="text-zinc-500">· {x.tf}</span>
                  {!x.lossExit && (
                    <span className="ml-1.5 rounded border border-amber-700/60 px-1 text-[10px] uppercase tracking-wider text-amber-400">
                      no stop
                    </span>
                  )}
                  <br />
                  <span className="text-zinc-500">
                    fit{" "}
                    <span className={x.fit.returnPct >= 0 ? "text-zinc-300" : "text-rose-400"}>{pct(x.fit.returnPct)}</span>{" "}
                    · test win {x.test.winRatePct?.toFixed(0) ?? "—"}% · DD -{x.test.maxDrawdownPct.toFixed(0)}% ·{" "}
                    {x.test.closedTrades} trades
                  </span>
                </span>
                <span className="shrink-0 text-right font-mono">
                  <span className="text-[10px] uppercase tracking-wider text-zinc-500">test </span>
                  <span className={x.test.returnPct >= 0 ? "text-emerald-400" : "text-rose-400"}>
                    {pct(x.test.returnPct)}
                  </span>
                  <br />
                  <span className="text-zinc-500">hold {pct(x.test.holdPct)}</span>
                </span>
              </button>
            ))
          ) : (
            <p className="text-xs text-zinc-500">No setting made 3+ closed trades on this pool and period.</p>
          )}
          {Array.from({ length: shown.hidden }).map((_, i) => (
            <div
              key={i}
              className="flex select-none items-center justify-between rounded-md border border-zinc-800 px-2.5 py-1.5 text-xs blur-[3px]"
              aria-hidden
            >
              <span>
                <span className="text-zinc-200">Strategy ••••</span>
                <br />
                <span className="text-zinc-500">win ••% · DD -••% · •• trades</span>
              </span>
              <span className="font-mono text-emerald-400">+••.•%</span>
            </div>
          ))}
          <p className="text-[11px] text-zinc-500">
            {shown.tested} settings tested
            {shown.results[0]
              ? ` · fit ${new Date(shown.results[0].from * 1000).toLocaleDateString("en-GB")}–${new Date(shown.results[0].splitAt * 1000).toLocaleDateString("en-GB")}, test after`
              : ""}
            . Click one to apply it to the whole period.
          </p>
        </div>
      )}

      {access && !pro && (shown?.hidden || limitReached) ? (
        <div className="space-y-1.5 rounded-md border border-zinc-800 bg-zinc-900/50 p-2.5">
          <p className="text-xs text-zinc-300">
            {limitReached ? "You used today's free search." : `${shown?.hidden} more results are hidden.`} A Pro Pass unlocks
            unlimited searches and every result.
          </p>
          {otherPro && (
            <p className="text-[11px] text-zinc-500">
              Pro is active for {otherPro.slice(0, 4)}…{otherPro.slice(-4)}, not for the connected wallet.
            </p>
          )}
          <div className="flex gap-2">
            <button className="btn px-3 py-1 text-xs" onClick={buyPass} disabled={busy !== ""}>
              {busy === "pass" ? "Confirm in wallet…" : `Get Pro Pass · ${fmtSol(PASS_PRICE_SOL)}`}
            </button>
            <button className="btn-ghost px-3 py-1 text-xs" onClick={() => unlock()} disabled={busy !== ""}>
              {busy === "unlock" ? "Sign in wallet…" : "I have a pass"}
            </button>
          </div>
        </div>
      ) : null}
      {error && <p className="text-xs text-rose-400">{error}</p>}
    </div>
  );
}
