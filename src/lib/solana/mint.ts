"use client";

import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import { generateSigner, publicKey, type Instruction } from "@metaplex-foundation/umi";
import { walletAdapterIdentity } from "@metaplex-foundation/umi-signer-wallet-adapters";
import { create, fetchAsset, mplCore, revokePluginAuthority, type CreateArgsPlugin } from "@metaplex-foundation/mpl-core";
import { base58 } from "@metaplex-foundation/umi/serializers";
import { Connection, VersionedTransaction } from "@solana/web3.js";
import type { WalletContextState } from "@solana/wallet-adapter-react";
import { RUN_PREFIX, runUri, SOLANA_RPC, STRATEGY_PREFIX, strategyUri, privateStrategyUri, passUri } from "./config";
import { FREE_PRICE, PASS_PREFIX, PASS_PRICE_SOL } from "../market/config";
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
  /** Licence price; 0 = not for sale (unless free). */
  priceSol: number;
  /** Give licences away for free (priceSol is ignored). */
  free?: boolean;
  /** Licences on sale: 0 = unlimited. */
  supply: number;
  /** Marketplace key: receives the fee; it manages the price attributes and is the Transfer Delegate of NFTs on resale. */
  marketAuthority: string;
}

/**
 * Publish a strategy: a Metaplex Core NFT. Public: the metadata URI carries the encoded rules.
 * Private: the server seals the rules first and the URI carries only a commitment + the sealed blob.
 * Licence price and supply go in the Attributes plugin, whose authority is the marketplace key: the server
 * changes them only for the current holder, so the rights move with the NFT if it is resold.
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
  if (!wallet.publicKey) throw new Error("Connect a wallet first");
  const plugins: CreateArgsPlugin[] = [
    {
      type: "Attributes",
      attributeList: [
        { key: "price_sol", value: o.free ? FREE_PRICE : String(Math.max(0, o.priceSol)) },
        { key: "supply", value: String(Math.max(0, Math.floor(o.supply))) },
      ],
      authority: { type: "Address", address: publicKey(o.marketAuthority) },
    },
  ];
  return mintCore(wallet, STRATEGY_PREFIX + cleanName(name), uri, { sol: o.feeSol, to: o.marketAuthority }, plugins);
}

/** Start a paper-trading run of a strategy: a Core NFT owned by the runner; its mint time is the start. */
export function mintRun(wallet: WalletContextState, strategyAsset: string, strategyName: string) {
  return mintCore(wallet, RUN_PREFIX + cleanName(strategyName), runUri(window.location.origin, strategyAsset));
}

/** Pro Pass: a Core NFT whose mint transaction pays PASS_PRICE_SOL to the treasury. */
export function mintPass(wallet: WalletContextState, marketAuthority: string) {
  return mintCore(wallet, PASS_PREFIX + "Pro", passUri(window.location.origin), {
    sol: PASS_PRICE_SOL,
    to: marketAuthority,
  });
}

/** Take an NFT (original or licence) off resale: the holder revokes the marketplace's Transfer Delegate. */
export async function delist(wallet: WalletContextState, assetAddress: string) {
  const umi = umiFor(wallet);
  const asset = await fetchAsset(umi, publicKey(assetAddress));
  const res = await revokePluginAuthority(umi, {
    asset: asset.publicKey,
    plugin: { type: "TransferDelegate" },
  }).sendAndConfirm(umi, {
    confirm: { commitment: "confirmed" },
  });
  return base58.deserialize(res.signature)[0];
}

/** Ask the server for a co-signed transaction, sign it in the wallet and send it. */
async function signServerTx(wallet: WalletContextState, url: string, body: Record<string, unknown>): Promise<string> {
  if (!wallet.publicKey || !wallet.signTransaction) throw new Error("Connect a wallet that can sign transactions");
  const r = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error ?? "Could not prepare the transaction");
  const tx = VersionedTransaction.deserialize(Uint8Array.from(atob(j.tx), (c) => c.charCodeAt(0)));
  const signed = await wallet.signTransaction(tx);
  const conn = new Connection(SOLANA_RPC, "confirmed");
  const sig = await conn.sendRawTransaction(signed.serialize());
  const conf = await conn.confirmTransaction(
    { signature: sig, blockhash: j.blockhash, lastValidBlockHeight: j.lastValidBlockHeight },
    "confirmed",
  );
  if (conf.value.err) throw new Error("The transaction failed");
  return sig;
}

const me = (wallet: WalletContextState) => wallet.publicKey?.toBase58() ?? "";

/**
 * Buy on the marketplace: the server builds and co-signs the sale, the buyer signs and sends it.
 * kind "license": mint a new licence of a strategy (asset = the strategy);
 * kind "resale": buy an original strategy or a licence that its holder put on sale (asset = that NFT).
 */
export function buyStrategy(wallet: WalletContextState, assetAddress: string, kind: "license" | "resale") {
  return kind === "license"
    ? signServerTx(wallet, "/api/market/license", { strategy: assetAddress, buyer: me(wallet) })
    : signServerTx(wallet, "/api/market/buy", { asset: assetAddress, buyer: me(wallet) });
}

/** Put an original strategy or a licence on resale at a price. */
export function listForSale(wallet: WalletContextState, assetAddress: string, priceSol: number) {
  return signServerTx(wallet, "/api/market/list", { asset: assetAddress, seller: me(wallet), priceSol });
}

/** Set the licence price and supply of a strategy you hold (price 0 stops sales; free gives licences away). */
export function setLicenseTerms(
  wallet: WalletContextState,
  assetAddress: string,
  priceSol: number,
  supply: number,
  free = false,
) {
  return signServerTx(wallet, "/api/market/terms", { asset: assetAddress, owner: me(wallet), priceSol, supply, free });
}

export function friendly(e: unknown): string {
  const m = (e as Error)?.message ?? String(e);
  if (/reject|denied|cancel/i.test(m)) return "You cancelled the transaction in your wallet.";
  if (/insufficient|0x1\b|lamports/i.test(m)) return "Not enough devnet SOL. Get some free at faucet.solana.com.";
  return m.slice(0, 200);
}
