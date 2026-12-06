"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { delist, friendly } from "@/lib/solana/mint";

/** Shown to the holder of a listed strategy: revokes the marketplace's Transfer Delegate. */
export function DelistButton({ asset, owner, onDone }: { asset: string; owner: string; onDone?: () => void }) {
  const wallet = useWallet();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (wallet.publicKey?.toBase58() !== owner) return null;

  async function go() {
    setBusy(true);
    setError("");
    try {
      await delist(wallet, asset);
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
      <button className="btn-ghost px-3 py-1 text-xs" onClick={go} disabled={busy}>
        {busy ? "Confirm in wallet…" : "Remove from sale"}
      </button>
      {error && <span className="text-xs text-rose-400">{error}</span>}
    </span>
  );
}
