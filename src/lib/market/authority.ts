// The marketplace's signing key. Sellers list a strategy by making this key the NFT's
// Transfer Delegate; a sale is one transaction the buyer signs (paying the seller) and this key
// co-signs (moving the NFT). It is derived from the server secret, so no extra setup is needed.
import "server-only";
import { KDF_SALT } from "@/lib/kdf";
import { hkdfSync } from "node:crypto";
import { createSignerFromKeypair, type Signer, type Umi } from "@metaplex-foundation/umi";
import { Keypair } from "@solana/web3.js";

let seed: Uint8Array | null = null;
function marketSeed(): Uint8Array {
  if (seed) return seed;
  const ikm = process.env.MARKET_SECRET || process.env.STRATEGY_SECRET || process.env.COINGECKO_API_KEY || "";
  if (!ikm) throw new Error("MARKET_SECRET is not set");
  seed = new Uint8Array(hkdfSync("sha256", ikm, KDF_SALT, "market-authority/v1", 32));
  return seed;
}

export const marketKeypair = () => Keypair.fromSeed(marketSeed());
export const marketAuthority = () => marketKeypair().publicKey.toBase58();
export const marketSigner = (umi: Umi): Signer =>
  createSignerFromKeypair(umi, umi.eddsa.createKeypairFromSeed(marketSeed()));

/** HMAC key for cookies (free-search counter, Pro session). */
export function cookieKey(): Buffer {
  return Buffer.from(hkdfSync("sha256", marketSeed(), KDF_SALT, "cookies/v1", 32));
}
