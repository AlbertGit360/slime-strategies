// Server-side helpers for marketplace transactions: the buyer or seller pays and signs, the
// marketplace key co-signs only its own part. See /api/market/*.
import "server-only";
import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import {
  createNoopSigner,
  publicKey,
  signerPayer,
  type Signer,
  type TransactionBuilder,
  type Umi,
} from "@metaplex-foundation/umi";
import { addPlugin, mplCore, updatePlugin, type AssetV1 } from "@metaplex-foundation/mpl-core";
import { SOLANA_RPC } from "../solana/config";
import { marketAuthority, marketSigner } from "./authority";

/** A umi whose payer is the user's wallet (a no-op signer: the wallet signs in the browser). */
export function umiFor(user: string): { umi: Umi; user: Signer } {
  const signer = createNoopSigner(publicKey(user));
  return { umi: createUmi(SOLANA_RPC).use(mplCore()).use(signerPayer(signer)), user: signer };
}

export const attrMap = (a: AssetV1) => new Map((a.attributes?.attributeList ?? []).map((x) => [x.key, x.value]));

/**
 * Who can change this asset's Attributes (price, supply, resale price), with `owner` asking.
 * - Strategies minted with the Attributes authority set to the marketplace key, and licences (whose
 *   update authority is the marketplace key): the server signs, after checking the owner.
 * - Older strategies: only their update authority (the author) can, so only if the author still owns it.
 */
export function attrAuthority(umi: Umi, a: AssetV1, owner: Signer): Signer | null {
  const market = marketAuthority();
  const ua = a.updateAuthority.address?.toString();
  const auth = a.attributes?.authority;
  if (!auth) return ua === market ? marketSigner(umi) : ua === owner.publicKey.toString() ? owner : null;
  if (auth.type === "Address") return auth.address?.toString() === market ? marketSigner(umi) : null;
  if (auth.type === "Owner") return owner;
  if (auth.type === "UpdateAuthority")
    return ua === market ? marketSigner(umi) : ua === owner.publicKey.toString() ? owner : null;
  return null;
}

/** Set Attributes (replacing the list): add the plugin with the marketplace key as its authority, or update it. */
export function setAttrs(umi: Umi, a: AssetV1, attrs: Map<string, string>, authority: Signer): TransactionBuilder {
  const attributeList = [...attrs].map(([key, value]) => ({ key, value }));
  return a.attributes
    ? updatePlugin(umi, { asset: a.publicKey, plugin: { type: "Attributes", attributeList }, authority })
    : addPlugin(umi, {
        asset: a.publicKey,
        plugin: { type: "Attributes", attributeList, authority: { type: "Address", address: publicKey(marketAuthority()) } },
        authority,
      });
}

/** Build, co-sign and serialize for the user to sign and send. */
export async function toResponse(umi: Umi, builder: TransactionBuilder, user: Signer, extra: Record<string, unknown> = {}) {
  const bh = await umi.rpc.getLatestBlockhash({ commitment: "confirmed" });
  const tx = await builder.setFeePayer(user).setBlockhash(bh).buildAndSign(umi);
  return Response.json({
    tx: Buffer.from(umi.transactions.serialize(tx)).toString("base64"),
    blockhash: bh.blockhash,
    lastValidBlockHeight: bh.lastValidBlockHeight,
    ...extra,
  });
}

export const fmtPrice = (n: number) => String(Math.round(n * 1e9) / 1e9);
