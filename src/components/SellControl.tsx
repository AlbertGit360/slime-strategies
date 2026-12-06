"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { friendly, listForSale } from "@/lib/solana/mint";
import { fmtSol, MAX_PRICE_SOL, RESALE_FEE_PCT, ROYALTY_PCT } from "@/lib/market/config";
import { DelistButton } from "./DelistButton";

/**
 * Resell an NFT you hold (an original strategy or a licence): set a price, and the marketplace key
 * becomes its Transfer Delegate. Shown only to the holder.
 */
export function SellControl({
  asset,
  owner,
  salePriceSol,
  what,
  author,
  onDone,
}: {
  asset: string;
  owner: string;
  salePriceSol: number | null;
  what: "licence" | "original";
  author?: string;
  onDone?: () => void;
}) {
  const wallet = useWallet();
  const router = useRouter();
  const [price, setPrice] = useState(salePriceSol ?? 0.05);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const me = wallet.publicKey?.toBase58() ?? "";
  if (me !== owner) return null;

  if (salePriceSol !== null)
    return (
      <span className="inline-flex flex-col items-end gap-1">
        <span className="text-xs text-zinc-400">
          On sale · <span className="font-mono text-zinc-200">{fmtSol(salePriceSol)}</span>
        </span>
        <DelistButton asset={asset} owner={owner} onDone={onDone} />
      </span>
    );

  if (!open)
    return (
      <button className="btn-ghost px-3 py-1 text-xs" onClick={() => setOpen(true)}>
        Sell {what}
      </button>
    );

  const cut = (author && author !== me ? ROYALTY_PCT : 0) + RESALE_FEE_PCT;
  async function go() {
    setBusy(true);
    setError("");
    try {
      await listForSale(wallet, asset, price);
      setOpen(false);
      onDone?.();
      router.refresh();
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <span className="inline-flex items-center gap-1">
        <input
          type="number"
          min={0.001}
          max={MAX_PRICE_SOL}
          step={0.01}
          className="input w-24 py-1 text-right font-mono text-xs"
          value={price}
          onChange={(e) => setPrice(Math.min(MAX_PRICE_SOL, Math.max(0, Number(e.target.value) || 0)))}
        />
        <span className="text-xs text-zinc-500">SOL</span>
        <button className="btn px-3 py-1 text-xs" onClick={go} disabled={busy || !(price > 0)}>
          {busy ? "Confirm…" : "List"}
        </button>
      </span>
      <span className="text-[11px] text-zinc-500">
        You receive {fmtSol(price * (1 - cut / 100))}
        {cut > RESALE_FEE_PCT ? ` (${ROYALTY_PCT}% royalty to the author, ${RESALE_FEE_PCT}% fee)` : ` (${RESALE_FEE_PCT}% fee)`}
      </span>
      {error && <span className="text-xs text-rose-400">{error}</span>}
    </span>
  );
}
