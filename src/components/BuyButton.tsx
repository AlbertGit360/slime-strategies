"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { buyStrategy, friendly } from "@/lib/solana/mint";
import { fmtSol } from "@/lib/market/config";

/**
 * Buy from the marketplace in one transaction.
 * kind "license": mint a licence (the author keeps the strategy); kind "nft": buy the NFT itself.
 */
export function BuyButton({
  asset,
  priceSol,
  owner,
  creator,
  kind,
  licensees = [],
  soldOut = false,
  small = false,
}: {
  asset: string;
  priceSol: number;
  owner: string;
  creator: string;
  kind: "license" | "nft";
  licensees?: string[];
  soldOut?: boolean;
  small?: boolean;
}) {
  const wallet = useWallet();
  const modal = useWalletModal();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const me = wallet.publicKey?.toBase58() ?? "";
  const blocked =
    kind === "license"
      ? me === creator
        ? "Your strategy"
        : licensees.includes(me)
          ? "You hold a licence"
          : soldOut
            ? "Sold out"
            : ""
      : me === owner
        ? "Your listing"
        : "";

  async function go() {
    if (!wallet.connected) return modal.setVisible(true);
    setBusy(true);
    setError("");
    try {
      await buyStrategy(wallet, asset, kind);
      router.push(`/s/${asset}?bought=1`);
      router.refresh();
    } catch (e) {
      setError(friendly(e));
      setBusy(false);
    }
  }

  return (
    <div className={small ? "" : "space-y-1"}>
      <button className={small ? "btn px-3 py-1 text-xs" : "btn w-full"} onClick={go} disabled={busy || !!blocked}>
        {busy ? "Confirm in wallet…" : blocked || `${kind === "license" ? "Buy licence" : "Buy"} · ${fmtSol(priceSol)}`}
      </button>
      {!small && !blocked && (
        <p className="text-xs text-zinc-500">
          {kind === "license"
            ? "One transaction: you pay the author and a licence NFT is minted to you. Private rules unlock for you."
            : "One transaction: you pay the holder, the NFT moves to you. Private rules unlock for you."}
        </p>
      )}
      {error && <p className="text-xs text-rose-400">{error}</p>}
    </div>
  );
}
