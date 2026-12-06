// Access to "Find best settings": free browsers get a few searches per UTC day and see the top
// result only; a Pro session (a wallet that holds a paid Pro Pass, proven by a signature) gets
// everything. State lives in HMAC-signed cookies: no database. Limits are in market/config.ts.
import "server-only";
import { createHmac, createPublicKey, timingSafeEqual, verify } from "node:crypto";
import { PublicKey } from "@solana/web3.js";
import { cookieKey } from "./authority";
import { proMessage } from "../strategy/reveal";

export const FREE_COOKIE = "ss_free";
export const PRO_COOKIE = "ss_pro";
const PRO_DAYS = 7;

const mac = (s: string) => createHmac("sha256", cookieKey()).update(s).digest("base64url");
const sign = (s: string) => `${s}.${mac(s)}`;
function open(v: string | undefined): string[] | null {
  if (!v) return null;
  const i = v.lastIndexOf(".");
  const body = v.slice(0, i);
  const a = Buffer.from(v.slice(i + 1));
  const b = Buffer.from(mac(body));
  return a.length === b.length && timingSafeEqual(a, b) ? body.split(".") : null;
}

export function readCookie(req: Request, name: string): string | undefined {
  const m = (req.headers.get("cookie") ?? "").match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return m?.[1];
}
const cookie = (name: string, value: string, maxAge: number) => `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;

const today = () => new Date().toISOString().slice(0, 10);

/** Searches already used today by this browser. */
export function freeUsed(req: Request): number {
  const v = open(readCookie(req, FREE_COOKIE));
  return v && v[0] === today() ? Number(v[1]) || 0 : 0;
}
export const freeCookie = (used: number) => cookie(FREE_COOKIE, sign(`${today()}.${used}`), 2 * 86400);

/** Wallet of a valid Pro session cookie, if any. */
export function proWallet(req: Request): string | null {
  const v = open(readCookie(req, PRO_COOKIE));
  return v && Number(v[1]) > Date.now() / 1000 ? v[0] : null;
}
export const proCookie = (wallet: string) =>
  cookie(PRO_COOKIE, sign(`${wallet}.${Math.floor(Date.now() / 1000) + PRO_DAYS * 86400}`), PRO_DAYS * 86400);

const SPKI_ED25519 = Buffer.from("302a300506032b6570032100", "hex");
/** Check a wallet's signature of proMessage(wallet, time), made in the last 5 minutes. */
export function verifyProSignature(wallet: string, time: number, signatureB64: string): boolean {
  if (!Number.isFinite(time) || Math.abs(Date.now() / 1000 - time) > 300) return false;
  const sig = Buffer.from(signatureB64, "base64");
  if (sig.length !== 64) return false;
  const key = createPublicKey({ key: Buffer.concat([SPKI_ED25519, new PublicKey(wallet).toBuffer()]), format: "der", type: "spki" });
  return verify(null, Buffer.from(proMessage(wallet, time)), key, sig);
}
