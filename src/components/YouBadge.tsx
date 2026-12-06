"use client";

import { useWallet } from "@solana/wallet-adapter-react";

/** "Your strategy" / "You hold this" / "You have a run" for the connected wallet. */
export function YouBadge({
  creator,
  owner,
  runOwners,
  licensees = [],
}: {
  creator: string;
  owner: string;
  runOwners: string[];
  licensees?: string[];
}) {
  const me = useWallet().publicKey?.toBase58();
  if (!me) return null;
  const tags = [
    me === creator && "Your strategy",
    me === owner && me !== creator && "You hold this NFT",
    licensees.includes(me) && "You hold a licence",
    runOwners.includes(me) && "You have a run",
  ].filter(Boolean) as string[];
  return (
    <>
      {tags.map((t) => (
        <span
          key={t}
          className="rounded border border-emerald-700/60 px-1.5 py-px text-[10px] uppercase tracking-wider text-emerald-400"
        >
          {t}
        </span>
      ))}
    </>
  );
}
