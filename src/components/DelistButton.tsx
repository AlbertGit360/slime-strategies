"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { delist, friendly, stopLicenses } from "@/lib/solana/mint";

/**
 * Take a strategy off the market. Licences: the creator sets the price to 0.
 * NFT listing (early listings): the holder revokes the marketplace's Transfer Delegate.
 */
export function DelistButton({
  asset,
  owner,
  kind = "nft",
  supply = null,
  onDone,
}: {
  asset: string;
  owner: string;
  kind?: "license" | "nft";
  supply?: number | null;
  onDone?: () => void;
}) {
  const wallet = useWallet();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (wallet.publicKey?.toBase58() !== owner) return null;

  async function go() {
    setBusy(true);
    setError("");
    try {
      if (kind === "license") await stopLicenses(wallet, asset, supply);
      else await delist(wallet, asset);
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
        {busy ? "Confirm in wallet…" : kind === "license" ? "Stop selling licences" : "Remove from sale"}
      </button>
      {error && <span className="text-xs text-rose-400">{error}</span>}
    </span>
  );
}
