// Private strategies: the rules are sealed so only the server (to run backtests) and the
// NFT holder (on request, by signing with their wallet) can read them.
//
// On-chain, the metadata URI of a private strategy carries two things:
//   commit = sha256(salt || code)            public commitment to the exact rules, set at mint time
//   sealed = AES-256-GCM(iv, salt || rules)  the rules, readable only with the server key
// After a reveal, anyone holding (code, salt) can recompute the commitment and check that the
// rules were not changed after the track record started.
import "server-only";
import { KDF_SALT } from "@/lib/kdf";
import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from "node:crypto";

const SALT = 16;
const IV = 12;
const TAG = 16;

let cachedKey: Buffer | null = null;
function key(): Buffer {
  if (cachedKey) return cachedKey;
  const secret = process.env.STRATEGY_SECRET || "";
  // Fallback so private strategies work on a deploy with only the CoinGecko key set. HKDF output
  // reveals nothing about the input. Set STRATEGY_SECRET to keep sealed rules readable if that key rotates.
  const ikm = secret || process.env.COINGECKO_API_KEY || "";
  if (!ikm) throw new Error("STRATEGY_SECRET is not set");
  cachedKey = Buffer.from(hkdfSync("sha256", ikm, KDF_SALT, "private-rules/v1", 32));
  return cachedKey;
}

/** Commitment to a strategy code: base64url(sha256(salt || utf8(code))). */
export function commitOf(code: string, salt: Buffer): string {
  return createHash("sha256").update(salt).update(code, "utf8").digest("base64url");
}

/** Seal a strategy code (the base64url string from encodeStrategy). */
export function seal(code: string): { commit: string; sealed: string } {
  const salt = randomBytes(SALT);
  const iv = randomBytes(IV);
  const rules = Buffer.from(code, "base64url"); // the compact JSON: shorter than the code itself
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([c.update(Buffer.concat([salt, rules])), c.final()]);
  return { commit: commitOf(code, salt), sealed: Buffer.concat([iv, body, c.getAuthTag()]).toString("base64url") };
}

/** Open a sealed strategy and check it against its on-chain commitment. Throws if anything is off. */
export function unseal(commit: string, sealed: string): { code: string; salt: string } {
  const buf = Buffer.from(sealed, "base64url");
  if (buf.length < IV + SALT + TAG + 2) throw new Error("bad sealed strategy");
  const d = createDecipheriv("aes-256-gcm", key(), buf.subarray(0, IV));
  d.setAuthTag(buf.subarray(buf.length - TAG));
  const plain = Buffer.concat([d.update(buf.subarray(IV, buf.length - TAG)), d.final()]);
  const salt = plain.subarray(0, SALT);
  const code = plain.subarray(SALT).toString("base64url");
  if (commitOf(code, salt) !== commit) throw new Error("commitment mismatch");
  return { code, salt: salt.toString("base64url") };
}
