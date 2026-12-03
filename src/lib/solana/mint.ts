"use client";

import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import { generateSigner } from "@metaplex-foundation/umi";
import { walletAdapterIdentity } from "@metaplex-foundation/umi-signer-wallet-adapters";
import { create, mplCore } from "@metaplex-foundation/mpl-core";
import { base58 } from "@metaplex-foundation/umi/serializers";
import type { WalletContextState } from "@solana/wallet-adapter-react";
import { MAX_NAME, RUN_PREFIX, runUri, SOLANA_RPC, STRATEGY_PREFIX, strategyUri } from "./config";

export interface Minted {
  asset: string;
  signature: string;
}

async function mintCore(wallet: WalletContextState, name: string, uri: string): Promise<Minted> {
  if (!wallet.publicKey) throw new Error("Connect a wallet first");
  const umi = createUmi(SOLANA_RPC).use(mplCore()).use(walletAdapterIdentity(wallet));
  const asset = generateSigner(umi);
  // The connected wallet pays, signs and becomes the owner and update authority.
  const res = await create(umi, { asset, name, uri }).sendAndConfirm(umi, { confirm: { commitment: "confirmed" } });
  return { asset: asset.publicKey.toString(), signature: base58.deserialize(res.signature)[0] };
}

export const cleanName = (s: string) => s.replace(/[^\p{L}\p{N} _.\-!?#]/gu, "").trim().slice(0, MAX_NAME);

/** Publish a strategy: a Metaplex Core NFT whose metadata URI carries the encoded rules. */
export function mintStrategy(wallet: WalletContextState, name: string, code: string) {
  return mintCore(wallet, STRATEGY_PREFIX + cleanName(name), strategyUri(window.location.origin, code));
}

/** Start a paper-trading run of a strategy: a Core NFT owned by the runner; its mint time is the start. */
export function mintRun(wallet: WalletContextState, strategyAsset: string, strategyName: string) {
  return mintCore(wallet, RUN_PREFIX + cleanName(strategyName), runUri(window.location.origin, strategyAsset));
}

export function friendly(e: unknown): string {
  const m = (e as Error)?.message ?? String(e);
  if (/reject|denied|cancel/i.test(m)) return "You cancelled the transaction in your wallet.";
  if (/insufficient|0x1\b|lamports/i.test(m)) return "Not enough devnet SOL. Get some free at faucet.solana.com.";
  return m.slice(0, 200);
}
