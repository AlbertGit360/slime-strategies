"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { friendly, setLicenseTerms } from "@/lib/solana/mint";
import { MAX_PRICE_SOL, MAX_SUPPLY } from "@/lib/market/config";

const inputCls = "input py-1 text-right font-mono text-xs";

/**
 * Licence price and supply of a strategy, editable by its current holder. priceSol: null = not on sale,
 * 0 = free licences. "Stop" sets price 0 without free, which ends sales.
 */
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
  const [price, setPrice] = useState(priceSol || 0.02);
  const [free, setFree] = useState(priceSol === 0);
  const [count, setCount] = useState(supply ?? 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (wallet.publicKey?.toBase58() !== owner) return null;

  async function save(p: number, f = false) {
    setBusy(true);
    setError("");
    try {
      await setLicenseTerms(wallet, asset, p, count, f);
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
          {priceSol !== null ? "Edit licences" : "Sell licences"}
        </button>
        {priceSol !== null && (
          <button className="btn-ghost px-3 py-1 text-xs" onClick={() => save(0)} disabled={busy}>
            {busy ? "Confirm in wallet…" : priceSol === 0 ? "Stop free licences" : "Stop selling licences"}
          </button>
        )}
        {error && <span className="w-full text-right text-xs text-rose-400">{error}</span>}
      </span>
    );

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <span className="inline-flex items-center gap-1 text-xs text-zinc-500">
        <label className="mr-1 inline-flex items-center gap-1">
          <input type="checkbox" checked={free} onChange={(e) => setFree(e.target.checked)} />
          Free
        </label>
        {!free && (
          <>
            <input
              type="number"
              min={0.001}
              max={MAX_PRICE_SOL}
              step={0.01}
              className={`${inputCls} w-20`}
              value={price}
              onChange={(e) => setPrice(Math.min(MAX_PRICE_SOL, Math.max(0, Number(e.target.value) || 0)))}
            />
            SOL
          </>
        )}
        ×
        <input
          type="number"
          min={0}
          max={MAX_SUPPLY}
          step={1}
          className={`${inputCls} w-16`}
          value={count}
          onChange={(e) => setCount(Math.min(MAX_SUPPLY, Math.max(0, Math.floor(Number(e.target.value) || 0))))}
        />
        <button
          className="btn px-3 py-1 text-xs"
          onClick={() => (free ? save(0, true) : save(price))}
          disabled={busy || !(free || price > 0)}
        >
          {busy ? "Confirm…" : "Save"}
        </button>
      </span>
      <span className="text-[11px] text-zinc-500">
        Supply 0 = unlimited. Free: one licence per wallet. Payments go to the holder of the strategy.
      </span>
      {error && <span className="text-xs text-rose-400">{error}</span>}
    </span>
  );
}
