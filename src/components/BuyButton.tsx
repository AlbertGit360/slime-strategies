"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { buyStrategy, friendly } from "@/lib/solana/mint";
import { fmtSol } from "@/lib/market/config";

/** Buy a listed strategy NFT: one transaction pays the owner and transfers the NFT. */
export function BuyButton({
  asset,
  priceSol,
  owner,
  small = false,
}: {
  asset: string;
  priceSol: number;
  owner: string;
  small?: boolean;
}) {
  const wallet = useWallet();
  const modal = useWalletModal();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const mine = wallet.publicKey?.toBase58() === owner;

  async function go() {
    if (!wallet.connected) return modal.setVisible(true);
    setBusy(true);
    setError("");
    try {
      await buyStrategy(wallet, asset);
      router.push(`/s/${asset}?bought=1`);
      router.refresh();
    } catch (e) {
      setError(friendly(e));
      setBusy(false);
    }
  }

  return (
    <div className={small ? "" : "space-y-1"}>
      <button className={small ? "btn px-3 py-1 text-xs" : "btn w-full"} onClick={go} disabled={busy || mine}>
        {busy ? "Confirm in wallet…" : mine ? "Your listing" : `Buy · ${fmtSol(priceSol)}`}
      </button>
      {!small && !mine && (
        <p className="text-xs text-zinc-500">
          One transaction: you pay the holder, the NFT moves to you. Private rules unlock for you.
        </p>
      )}
      {error && <p className="text-xs text-rose-400">{error}</p>}
    </div>
  );
}
