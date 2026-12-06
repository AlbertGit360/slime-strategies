"use client";

import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import { generateSigner, publicKey, type Instruction } from "@metaplex-foundation/umi";
import { walletAdapterIdentity } from "@metaplex-foundation/umi-signer-wallet-adapters";
import { create, fetchAsset, mplCore, revokePluginAuthority, type CreateArgsPlugin } from "@metaplex-foundation/mpl-core";
import { base58 } from "@metaplex-foundation/umi/serializers";
import { Connection, VersionedTransaction } from "@solana/web3.js";
import type { WalletContextState } from "@solana/wallet-adapter-react";
import { MAX_NAME, RUN_PREFIX, runUri, SOLANA_RPC, STRATEGY_PREFIX, strategyUri, privateStrategyUri, passUri } from "./config";
import { PASS_PREFIX, PASS_PRICE_SOL } from "../market/config";
import { toLamports, transferSolIx } from "../market/sol";

export interface Minted {
  asset: string;
  signature: string;
}

const umiFor = (wallet: WalletContextState) => createUmi(SOLANA_RPC).use(mplCore()).use(walletAdapterIdentity(wallet));

/** Mint a Core asset from the connected wallet, paying `feeSol` to the treasury in the same transaction. */
async function mintCore(
  wallet: WalletContextState,
  name: string,
  uri: string,
  fee?: { sol: number; to: string },
  plugins?: CreateArgsPlugin[],
): Promise<Minted> {
  if (!wallet.publicKey) throw new Error("Connect a wallet first");
  const umi = umiFor(wallet);
  const asset = generateSigner(umi);
  // The connected wallet pays, signs and becomes the owner and update authority.
  let tx = create(umi, { asset, name, uri, plugins });
  if (fee && fee.sol > 0) {
    const ix: Instruction = transferSolIx(umi.identity, fee.to, toLamports(fee.sol));
    tx = tx.add({ instruction: ix, signers: [umi.identity], bytesCreatedOnChain: 0 });
  }
  const res = await tx.sendAndConfirm(umi, { confirm: { commitment: "confirmed" } });
  return { asset: asset.publicKey.toString(), signature: base58.deserialize(res.signature)[0] };
}

export const cleanName = (s: string) => s.replace(/[^\p{L}\p{N} _.\-!?#]/gu, "").trim().slice(0, MAX_NAME);

export interface PublishOptions {
  isPrivate: boolean;
  feeSol: number;
  /** Asking price; 0 = not for sale. */
  priceSol: number;
  /** Marketplace key: receives the fee and becomes Transfer Delegate when the strategy is listed. */
  marketAuthority: string;
}

/**
 * Publish a strategy: a Metaplex Core NFT. Public: the metadata URI carries the encoded rules.
 * Private: the server seals the rules first and the URI carries only a commitment + the sealed blob.
 * Listed: the marketplace key becomes the Transfer Delegate and the price is stored in the Attributes plugin.
 */
export async function mintStrategy(wallet: WalletContextState, name: string, code: string, o: PublishOptions) {
  const origin = window.location.origin;
  let uri = strategyUri(origin, code);
  if (o.isPrivate) {
    const r = await fetch("/api/seal", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code }) });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error ?? "Could not seal the rules");
    uri = privateStrategyUri(origin, j.commit, j.sealed);
  }
  const plugins: CreateArgsPlugin[] | undefined =
    o.priceSol > 0
      ? [
          { type: "TransferDelegate", authority: { type: "Address", address: publicKey(o.marketAuthority) } },
          { type: "Attributes", attributeList: [{ key: "price_sol", value: String(o.priceSol) }] },
        ]
      : undefined;
  return mintCore(wallet, STRATEGY_PREFIX + cleanName(name), uri, { sol: o.feeSol, to: o.marketAuthority }, plugins);
}

/** Start a paper-trading run of a strategy: a Core NFT owned by the runner; its mint time is the start. */
export function mintRun(wallet: WalletContextState, strategyAsset: string, strategyName: string) {
  return mintCore(wallet, RUN_PREFIX + cleanName(strategyName), runUri(window.location.origin, strategyAsset));
}

/** Pro Pass: a Core NFT whose mint transaction pays PASS_PRICE_SOL to the treasury. */
export function mintPass(wallet: WalletContextState, marketAuthority: string) {
  return mintCore(wallet, PASS_PREFIX + "Pro", passUri(window.location.origin), { sol: PASS_PRICE_SOL, to: marketAuthority });
}

/** Take a strategy off the market: the owner revokes the marketplace's Transfer Delegate. */
export async function delist(wallet: WalletContextState, assetAddress: string) {
  const umi = umiFor(wallet);
  const asset = await fetchAsset(umi, publicKey(assetAddress));
  const res = await revokePluginAuthority(umi, { asset: asset.publicKey, plugin: { type: "TransferDelegate" } }).sendAndConfirm(umi, {
    confirm: { commitment: "confirmed" },
  });
  return base58.deserialize(res.signature)[0];
}

/** Buy a listed strategy: the server builds and co-signs the sale, the buyer signs and sends it. */
export async function buyStrategy(wallet: WalletContextState, assetAddress: string): Promise<string> {
  if (!wallet.publicKey || !wallet.signTransaction) throw new Error("Connect a wallet that can sign transactions");
  const r = await fetch("/api/market/buy", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ asset: assetAddress, buyer: wallet.publicKey.toBase58() }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error ?? "Could not prepare the purchase");
  const tx = VersionedTransaction.deserialize(Uint8Array.from(atob(j.tx), (c) => c.charCodeAt(0)));
  const signed = await wallet.signTransaction(tx);
  const conn = new Connection(SOLANA_RPC, "confirmed");
  const sig = await conn.sendRawTransaction(signed.serialize());
  const conf = await conn.confirmTransaction({ signature: sig, blockhash: j.blockhash, lastValidBlockHeight: j.lastValidBlockHeight }, "confirmed");
  if (conf.value.err) throw new Error("The purchase transaction failed");
  return sig;
}

export function friendly(e: unknown): string {
  const m = (e as Error)?.message ?? String(e);
  if (/reject|denied|cancel/i.test(m)) return "You cancelled the transaction in your wallet.";
  if (/insufficient|0x1\b|lamports/i.test(m)) return "Not enough devnet SOL. Get some free at faucet.solana.com.";
  return m.slice(0, 200);
}
