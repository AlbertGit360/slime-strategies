"use client";

import { useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { templateById } from "@/lib/strategy/templates";
import { revealMessage } from "@/lib/strategy/reveal";
import type { Strategy } from "@/lib/strategy/types";

interface Revealed {
  code: string;
  salt: string;
  commit: string;
  strategy: Strategy;
}

const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const b64urlToBytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const bytesToB64url = (u: Uint8Array) => b64(u).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/** Recompute sha256(salt || code) in the browser: the server is not trusted for this check. */
async function checkCommit(r: Revealed): Promise<boolean> {
  const salt = b64urlToBytes(r.salt);
  const code = new TextEncoder().encode(r.code);
  const buf = new Uint8Array(salt.length + code.length);
  buf.set(salt);
  buf.set(code, salt.length);
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", buf));
  return bytesToB64url(h) === r.commit;
}

export function RevealButton({ address, owner, licensees = [] }: { address: string; owner: string; licensees?: string[] }) {
  const wallet = useWallet();
  const modal = useWalletModal();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [rev, setRev] = useState<(Revealed & { ok: boolean }) | null>(null);
  const me = wallet.publicKey?.toBase58() ?? "";
  const isHolder = me === owner || licensees.includes(me);

  async function go() {
    if (!wallet.connected) return modal.setVisible(true);
    if (!wallet.signMessage) return setError("This wallet cannot sign messages.");
    setBusy(true);
    setError("");
    try {
      const time = Math.floor(Date.now() / 1000);
      const sig = await wallet.signMessage(new TextEncoder().encode(revealMessage(address, time)));
      const r = await fetch("/api/reveal", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address, time, signature: b64(sig), wallet: wallet.publicKey!.toBase58() }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Reveal failed");
      setRev({ ...j, ok: await checkCommit(j) });
    } catch (e) {
      const m = (e as Error).message ?? "";
      setError(/reject|denied|cancel/i.test(m) ? "You cancelled the signature in your wallet." : m.slice(0, 200));
    } finally {
      setBusy(false);
    }
  }

  if (rev) {
    const t = templateById(rev.strategy.template)!;
    return (
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2 text-xs">
          {t.params.map((p) => (
            <span key={p.key} className="rounded border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-zinc-400">
              {p.label}: <b className="font-mono font-medium text-zinc-200">{rev.strategy.params[p.key]}</b>
            </span>
          ))}
          <span className="rounded border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-zinc-400">
            Fee + slippage %: <b className="font-mono font-medium text-zinc-200">{rev.strategy.feePct}</b>
          </span>
        </div>
        <p className={`text-xs ${rev.ok ? "text-emerald-400" : "text-rose-400"}`}>
          {rev.ok
            ? "Verified: sha256(salt + rules) matches the commitment minted on-chain: these are the rules the track record was built with."
            : "Mismatch: the revealed rules do NOT match the on-chain commitment."}
        </p>
        <details className="text-xs text-zinc-500">
          <summary className="cursor-pointer">Proof data</summary>
          <div className="mt-1 break-all font-mono">
            rules: {rev.code}
            <br />
            salt: {rev.salt}
            <br />
            commitment: {rev.commit}
          </div>
        </details>
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <button className="btn-ghost text-sm" onClick={go} disabled={busy}>
        {busy ? "Sign in your wallet…" : !wallet.connected ? "Connect wallet to reveal" : "Reveal rules (holder or licensee)"}
      </button>
      {wallet.connected && !isHolder && (
        <p className="text-xs text-zinc-500">Only the holder of this NFT or of a licence can reveal its rules.</p>
      )}
      {error && <p className="text-sm text-rose-400">{error}</p>}
    </div>
  );
}
