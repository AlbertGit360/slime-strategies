"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { friendly, mintRun } from "@/lib/solana/mint";

export function RunButton({ strategy, name }: { strategy: string; name: string }) {
  const wallet = useWallet();
  const modal = useWalletModal();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function go() {
    if (!wallet.connected) return modal.setVisible(true);
    setBusy(true);
    setError("");
    try {
      const m = await mintRun(wallet, strategy, name);
      router.push(`/r/${m.asset}?tx=${m.signature}`);
    } catch (e) {
      setError(friendly(e));
      setBusy(false);
    }
  }

  return (
    <div className="max-w-xs space-y-1">
      <button className="btn w-full" onClick={go} disabled={busy}>
        {busy ? "Confirm in your wallet…" : wallet.connected ? "Start paper run · mint run NFT" : "Connect wallet to run"}
      </button>
      <p className="text-xs text-zinc-500">Paper trading starts at the block time of your mint. No real funds are traded.</p>
      {error && <p className="text-sm text-rose-400">{error}</p>}
    </div>
  );
}
