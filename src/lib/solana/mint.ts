"use client";

import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import { generateSigner, publicKey, type Instruction } from "@metaplex-foundation/umi";
import { walletAdapterIdentity } from "@metaplex-foundation/umi-signer-wallet-adapters";
import {
  create,
  fetchAsset,
  mplCore,
  revokePluginAuthority,
  updatePlugin,
  type CreateArgsPlugin,
} from "@metaplex-foundation/mpl-core";
import { base58 } from "@metaplex-foundation/umi/serializers";
import { Connection, VersionedTransaction } from "@solana/web3.js";
import type { WalletContextState } from "@solana/wallet-adapter-react";
import { RUN_PREFIX, runUri, SOLANA_RPC, STRATEGY_PREFIX, strategyUri, privateStrategyUri, passUri } from "./config";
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

import { cleanName } from "./names";
export { cleanName };

export interface PublishOptions {
  isPrivate: boolean;
  feeSol: number;
  /** Licence price; 0 = not for sale. */
  priceSol: number;
  /** Licences on sale: 0 = unlimited. */
  supply: number;
  /** Marketplace key: receives the fee and becomes Transfer Delegate when the strategy is listed. */
  marketAuthority: string;
}

/**
 * Publish a strategy: a Metaplex Core NFT. Public: the metadata URI carries the encoded rules.
 * Private: the server seals the rules first and the URI carries only a commitment + the sealed blob.
 * For sale: the licence price and supply go in the Attributes plugin; the creator keeps the NFT and can change them.
 */
export async function mintStrategy(wallet: WalletContextState, name: string, code: string, o: PublishOptions) {
  const origin = window.location.origin;
  let uri = strategyUri(origin, code);
  if (o.isPrivate) {
    const r = await fetch("/api/seal", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ code }),
    });
    const j = await r.json();
    if (!r.ok) throw new Error(j.error ?? "Could not seal the rules");
    uri = privateStrategyUri(origin, j.commit, j.sealed);
  }
  const plugins: CreateArgsPlugin[] | undefined =
    o.priceSol > 0
      ? [
          {
            type: "Attributes",
            attributeList: [
              { key: "price_sol", value: String(o.priceSol) },
              { key: "supply", value: String(Math.max(0, Math.floor(o.supply))) },
            ],
          },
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
  const res = await revokePluginAuthority(umi, { asset: asset.publicKey, plugin: { type: "TransferDelegate" } }).sendAndConfirm(
    umi,
    {
      confirm: { commitment: "confirmed" },
    },
  );
  return base58.deserialize(res.signature)[0];
}

/** Stop selling licences: the creator sets the price attribute to 0 (the supply is kept). */
export async function stopLicenses(wallet: WalletContextState, assetAddress: string, supply: number | null) {
  const umi = umiFor(wallet);
  const res = await updatePlugin(umi, {
    asset: publicKey(assetAddress),
    plugin: {
      type: "Attributes",
      attributeList: [
        { key: "price_sol", value: "0" },
        { key: "supply", value: String(supply ?? 0) },
      ],
    },
  }).sendAndConfirm(umi, { confirm: { commitment: "confirmed" } });
  return base58.deserialize(res.signature)[0];
}

/**
 * Buy from the marketplace: the server builds and co-signs the sale, the buyer signs and sends it.
 * kind "license": mint a licence of the strategy; kind "nft": buy the strategy NFT itself (early listings).
 */
export async function buyStrategy(
  wallet: WalletContextState,
  assetAddress: string,
  kind: "license" | "nft" = "license",
): Promise<string> {
  if (!wallet.publicKey || !wallet.signTransaction) throw new Error("Connect a wallet that can sign transactions");
  const buyer = wallet.publicKey.toBase58();
  const r = await fetch(kind === "license" ? "/api/market/license" : "/api/market/buy", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(kind === "license" ? { strategy: assetAddress, buyer } : { asset: assetAddress, buyer }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error ?? "Could not prepare the purchase");
  const tx = VersionedTransaction.deserialize(Uint8Array.from(atob(j.tx), (c) => c.charCodeAt(0)));
  const signed = await wallet.signTransaction(tx);
  const conn = new Connection(SOLANA_RPC, "confirmed");
  const sig = await conn.sendRawTransaction(signed.serialize());
  const conf = await conn.confirmTransaction(
    { signature: sig, blockhash: j.blockhash, lastValidBlockHeight: j.lastValidBlockHeight },
    "confirmed",
  );
  if (conf.value.err) throw new Error("The purchase transaction failed");
  return sig;
}

export function friendly(e: unknown): string {
  const m = (e as Error)?.message ?? String(e);
  if (/reject|denied|cancel/i.test(m)) return "You cancelled the transaction in your wallet.";
  if (/insufficient|0x1\b|lamports/i.test(m)) return "Not enough devnet SOL. Get some free at faucet.solana.com.";
  return m.slice(0, 200);
}
