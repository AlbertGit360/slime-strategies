"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { buyStrategy, friendly } from "@/lib/solana/mint";
import { fmtLicence, fmtSol } from "@/lib/market/config";

/**
 * Buy on the marketplace in one transaction.
 * kind "license": mint a new licence of a strategy (asset = the strategy, seller = its holder).
 * kind "resale": buy an NFT its holder put on sale (asset = an original strategy or a licence).
 */
export function BuyButton({
  asset,
  strategy = asset,
  priceSol,
  seller,
  kind,
  what = "licence",
  licensees = [],
  soldOut = false,
  small = false,
}: {
  asset: string;
  /** Strategy page to open after the purchase. */
  strategy?: string;
  priceSol: number;
  seller: string;
  kind: "license" | "resale";
  /** Resale only: what is sold. */
  what?: "licence" | "original";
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
  const holdsLicence = what === "licence" && licensees.includes(me);
  const blocked = !me
    ? ""
    : kind === "license"
      ? me === seller
        ? "You hold this strategy"
        : holdsLicence
          ? "You hold a licence"
          : soldOut
            ? "Sold out"
            : ""
      : me === seller
        ? "Your listing"
        : holdsLicence
          ? "You hold a licence"
          : "";

  async function go() {
    if (!wallet.connected) return modal.setVisible(true);
    setBusy(true);
    setError("");
    try {
      await buyStrategy(wallet, asset, kind);
      router.push(`/s/${strategy}?bought=1`);
      router.refresh();
    } catch (e) {
      setError(friendly(e));
    } finally {
      // On the same page the button stays mounted: free it so it shows "You hold a licence" after the refresh.
      setBusy(false);
    }
  }

  const free = kind === "license" && priceSol <= 0;
  const label = kind === "license" ? (free ? "Get licence" : "Buy licence") : what === "original" ? "Buy original" : "Buy";
  return (
    <div className={small ? "" : "space-y-1"}>
      <button className={small ? "btn px-3 py-1 text-xs" : "btn w-full"} onClick={go} disabled={busy || !!blocked}>
        {busy
          ? "Confirm in wallet…"
          : blocked || `${label} · ${kind === "license" ? fmtLicence(priceSol) : fmtSol(priceSol)}`}
      </button>
      {!small && !blocked && (
        <p className="text-xs text-zinc-500">
          {free
            ? "Free licence, one per wallet: a licence NFT is minted to you (you pay only the network fee). Private rules unlock for you."
            : kind === "license"
              ? "One transaction: you pay the holder of the strategy and a licence NFT is minted to you. Private rules unlock for you."
              : what === "original"
                ? "One transaction: you pay the holder and the original moves to you, with the right to sell licences and receive their payments."
                : "One transaction: you pay the holder and the licence moves to you. Private rules unlock for you."}
        </p>
      )}
      {error && <p className="text-xs text-rose-400">{error}</p>}
    </div>
  );
}
