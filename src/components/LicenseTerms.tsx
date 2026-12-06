"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { friendly, setLicenseTerms } from "@/lib/solana/mint";
import { MAX_PRICE_SOL, MAX_SUPPLY } from "@/lib/market/config";

/** Licence price and supply of a strategy, editable by its current holder (price 0 stops sales). */
export function LicenseTerms({
  asset,
  owner,
  priceSol,
  supply,
  onDone,
}: {
  asset: string;
  owner: string;
  priceSol: number | null;
  supply: number | null;
  onDone?: () => void;
}) {
  const wallet = useWallet();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [price, setPrice] = useState(priceSol ?? 0.02);
  const [count, setCount] = useState(supply ?? 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (wallet.publicKey?.toBase58() !== owner) return null;

  async function save(p: number) {
    setBusy(true);
    setError("");
    try {
      await setLicenseTerms(wallet, asset, p, count);
      setOpen(false);
      onDone?.();
      router.refresh();
    } catch (e) {
      setError(friendly(e));
    } finally {
      setBusy(false);
    }
  }

  if (!open)
    return (
      <span className="inline-flex flex-wrap justify-end gap-1">
        <button className="btn-ghost px-3 py-1 text-xs" onClick={() => setOpen(true)}>
          {priceSol ? "Edit licences" : "Sell licences"}
        </button>
        {!!priceSol && (
          <button className="btn-ghost px-3 py-1 text-xs" onClick={() => save(0)} disabled={busy}>
            {busy ? "Confirm in wallet…" : "Stop selling licences"}
          </button>
        )}
        {error && <span className="w-full text-right text-xs text-rose-400">{error}</span>}
      </span>
    );

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <span className="inline-flex items-center gap-1 text-xs text-zinc-500">
        <input
          type="number"
          min={0.001}
          max={MAX_PRICE_SOL}
          step={0.01}
          className="input w-20 py-1 text-right font-mono text-xs"
          value={price}
          onChange={(e) => setPrice(Math.min(MAX_PRICE_SOL, Math.max(0, Number(e.target.value) || 0)))}
        />
        SOL ×
        <input
          type="number"
          min={0}
          max={MAX_SUPPLY}
          step={1}
          className="input w-16 py-1 text-right font-mono text-xs"
          value={count}
          onChange={(e) => setCount(Math.min(MAX_SUPPLY, Math.max(0, Math.floor(Number(e.target.value) || 0))))}
        />
        <button className="btn px-3 py-1 text-xs" onClick={() => save(price)} disabled={busy || !(price > 0)}>
          {busy ? "Confirm…" : "Save"}
        </button>
      </span>
      <span className="text-[11px] text-zinc-500">Supply 0 = unlimited. Licence payments go to the holder of the strategy.</span>
      {error && <span className="text-xs text-rose-400">{error}</span>}
    </span>
  );
}
