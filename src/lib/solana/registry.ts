import "server-only";
import { cacheLife } from "next/cache";
import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import { publicKey } from "@metaplex-foundation/umi";
import { fetchAsset, getAssetV1GpaBuilder, Key, mplCore } from "@metaplex-foundation/mpl-core";
import { Connection, PublicKey } from "@solana/web3.js";
import { decodeStrategy } from "../strategy/codec";
import { unseal } from "../strategy/sealed";
import { marketAuthority } from "../market/authority";
import { FREE_PRICE, PASS_PRICE_SOL } from "../market/config";
import type { Strategy } from "../strategy/types";
import {
  hasPrefix,
  LICENSE_PREFIXES,
  NAME_OFFSET,
  PASS_PREFIXES,
  parseUri,
  type ParsedUri,
  type Prefixes,
  RUN_PREFIXES,
  SOLANA_RPC,
  STRATEGY_PREFIXES,
  stripPrefix,
} from "./config";

const umi = () => createUmi(SOLANA_RPC).use(mplCore());

export interface StrategyAsset {
  address: string;
  owner: string;
  creator: string;
  strategy: Strategy;
  /** Server only: never pass to the browser for a private strategy. */
  code: string;
  /** Private: only a commitment to the rules is public, the rules are sealed. */
  private: boolean;
  commit: string | null;
  /**
   * Licences on sale (primary market): the holder of the original sells licences at priceSol, up to
   * supply (null = unlimited). The original stays with its holder, who receives the payments.
   */
  listing: { kind: "license"; priceSol: number; supply: number | null } | null;
  /** The original NFT itself is on resale (secondary market): the marketplace key is its Transfer Delegate. */
  sale: { priceSol: number } | null;
}

export interface RunAsset {
  address: string;
  owner: string;
  strategyAddress: string;
  name: string;
}

type CoreAsset = {
  publicKey: string;
  owner: string;
  name: string;
  uri: string;
  updateAuthority: { address?: string };
  transferDelegate?: { authority: { type: string; address?: string } };
  attributes?: { attributeList: { key: string; value: string }[] };
};

const attrOf = (a: CoreAsset, k: string) => a.attributes?.attributeList.find((x) => x.key === k)?.value;

export function listingOf(a: CoreAsset): StrategyAsset["listing"] {
  const raw = attrOf(a, "price_sol");
  // "free": licences are given away (price 0). A numeric 0 means licences are not on sale.
  const price = raw === FREE_PRICE ? 0 : Number(raw);
  const supply = attrOf(a, "supply");
  if (!Number.isFinite(price) || (price <= 0 && raw !== FREE_PRICE) || supply === undefined) return null;
  const n = Number(supply);
  return { kind: "license", priceSol: price, supply: Number.isFinite(n) && n > 0 ? Math.floor(n) : null };
}

/**
 * Resale price of a Core asset (an original strategy or a licence): the marketplace key is its Transfer
 * Delegate and `resale_sol` is set. Early one-of-one listings used `price_sol` without `supply`.
 */
export function saleOf(a: CoreAsset): { priceSol: number } | null {
  const d = a.transferDelegate?.authority;
  if (d?.type !== "Address" || d.address?.toString() !== marketAuthority()) return null;
  const legacy = attrOf(a, "supply") === undefined ? attrOf(a, "price_sol") : undefined;
  const price = Number(attrOf(a, "resale_sol") ?? legacy);
  return Number.isFinite(price) && price > 0 ? { priceSol: price } : null;
}

function toStrategy(a: CoreAsset): StrategyAsset | null {
  if (!hasPrefix(a.name, STRATEGY_PREFIXES)) return null;
  const u = parseUri(a.uri);
  if (!u || (u.kind !== "s" && u.kind !== "p")) return null;
  try {
    const code = u.kind === "s" ? u.code : unseal(u.commit, u.sealed).code;
    return {
      address: a.publicKey,
      owner: a.owner,
      creator: a.updateAuthority.address ?? "",
      strategy: decodeStrategy(code, stripPrefix(a.name, STRATEGY_PREFIXES)),
      code,
      private: u.kind === "p",
      commit: u.kind === "p" ? u.commit : null,
      listing: listingOf(a),
      sale: saleOf(a),
    };
  } catch {
    return null; // not our format, or sealed with another key
  }
}

function toRun(a: { publicKey: string; owner: string; name: string; uri: string }): RunAsset | null {
  if (!hasPrefix(a.name, RUN_PREFIXES)) return null;
  const u = parseUri(a.uri);
  if (!u || u.kind !== "r") return null;
  return { address: a.publicKey, owner: a.owner, strategyAddress: u.strategy, name: stripPrefix(a.name, RUN_PREFIXES) };
}

/** Core assets whose name starts with any of the prefixes (current and legacy), one GPA query each. */
/**
 * Last good answer per prefix list. The public devnet RPC rate-limits getProgramAccounts (429); web3.js
 * already retries with backoff, and if it still fails the lists fall back to what was read last, so a page
 * shows slightly old data instead of an error or an empty market. Sale checks (supply, one licence per
 * wallet) pass fresh = true and never use the fallback.
 */
const lastGood = new Map<string, Awaited<ReturnType<typeof readByPrefix>>>();

async function byPrefix(prefixes: Prefixes, fresh = false) {
  const key = prefixes.join("|");
  try {
    const r = await readByPrefix(prefixes);
    lastGood.set(key, r);
    return r;
  } catch (e) {
    const old = fresh ? undefined : lastGood.get(key);
    if (old) return old;
    throw e;
  }
}

async function readByPrefix(prefixes: Prefixes) {
  const lists = await Promise.all(
    prefixes.map((prefix) =>
      getAssetV1GpaBuilder(umi())
        .whereField("key", Key.AssetV1)
        .where(NAME_OFFSET, new TextEncoder().encode(prefix))
        .getDeserialized(),
    ),
  );
  return lists.flat();
}

export async function listStrategies(): Promise<StrategyAsset[]> {
  "use cache";
  cacheLife("seconds");
  const assets = await byPrefix(STRATEGY_PREFIXES);
  return assets.map((a) => toStrategy(a as unknown as CoreAsset)).filter((x): x is StrategyAsset => x !== null);
}

export async function listRuns(): Promise<RunAsset[]> {
  "use cache";
  cacheLife("seconds");
  const assets = await byPrefix(RUN_PREFIXES);
  return assets.map((a) => toRun(a)).filter((x): x is RunAsset => x !== null);
}

export async function getStrategy(address: string): Promise<StrategyAsset | null> {
  try {
    return toStrategy((await fetchAsset(umi(), publicKey(address))) as unknown as CoreAsset);
  } catch {
    return null;
  }
}

/** Owner, name and parsed URI of a strategy NFT, read fresh from the chain (no cache). */
export async function getStrategyRaw(address: string): Promise<{ owner: string; name: string; uri: ParsedUri } | null> {
  try {
    const a = await fetchAsset(umi(), publicKey(address));
    const uri = parseUri(a.uri);
    if (!hasPrefix(a.name, STRATEGY_PREFIXES) || !uri) return null;
    return { owner: a.owner, name: stripPrefix(a.name, STRATEGY_PREFIXES), uri };
  } catch {
    return null;
  }
}

export async function getRun(address: string): Promise<RunAsset | null> {
  try {
    return toRun(await fetchAsset(umi(), publicKey(address)));
  } catch {
    return null;
  }
}

/** Block time of an account's first transaction: for a Core asset, the mint. Verifiable by anyone. */
export async function mintTime(address: string): Promise<{ time: number; signature: string }> {
  "use cache";
  cacheLife("days");
  const conn = new Connection(SOLANA_RPC, "confirmed");
  let before: string | undefined;
  let oldest: { blockTime?: number | null; signature: string } | undefined;
  for (let page = 0; page < 5; page++) {
    const sigs = await conn.getSignaturesForAddress(new PublicKey(address), { before, limit: 1000 });
    if (!sigs.length) break;
    oldest = sigs[sigs.length - 1];
    if (sigs.length < 1000) break;
    before = oldest.signature;
  }
  // Throw (not cached) rather than cache a missing answer for days.
  if (!oldest?.blockTime) throw new Error("mint transaction not found yet");
  return { time: oldest.blockTime, signature: oldest.signature };
}

/**
 * Does this wallet hold a Pro Pass whose mint transaction paid the pass price to the treasury?
 * Anyone can mint an asset with the pass name, so the payment is checked on-chain.
 */
export async function hasProPass(wallet: string): Promise<boolean> {
  "use cache";
  cacheLife("minutes");
  const passes = (await byPrefix(PASS_PREFIXES)).filter((a) => a.owner.toString() === wallet);
  const conn = new Connection(SOLANA_RPC, "confirmed");
  for (const p of passes) {
    try {
      const { signature } = await mintTime(p.publicKey.toString());
      const tx = await conn.getTransaction(signature, { maxSupportedTransactionVersion: 0, commitment: "confirmed" });
      if (!tx?.meta || tx.meta.err) continue;
      const keys = tx.transaction.message.getAccountKeys().staticAccountKeys.map((k) => k.toBase58());
      const i = keys.indexOf(marketAuthority());
      if (i >= 0 && tx.meta.postBalances[i] - tx.meta.preBalances[i] >= Math.round(PASS_PRICE_SOL * 1e9) - 1) return true;
    } catch {
      // not confirmed yet or RPC hiccup: try the next pass
    }
  }
  return false;
}

export interface LicenseAsset {
  address: string;
  owner: string;
  strategyAddress: string;
  name: string;
  /** On resale by its holder. */
  sale: { priceSol: number } | null;
}

/**
 * Licences: Core assets whose update authority is the marketplace key. Only the server can create
 * those (it co-signs every licence sale), so a licence with this authority was paid for and is
 * within the strategy's supply. Anyone can copy the name, not the authority.
 */
async function readLicenses(fresh = false): Promise<LicenseAsset[]> {
  const market = marketAuthority();
  const assets = await byPrefix(LICENSE_PREFIXES, fresh);
  return assets
    .filter((a) => a.updateAuthority.address?.toString() === market)
    .map((a) => {
      const u = parseUri(a.uri);
      return u?.kind === "l"
        ? {
            address: a.publicKey.toString(),
            owner: a.owner.toString(),
            strategyAddress: u.strategy,
            name: stripPrefix(a.name, LICENSE_PREFIXES),
            sale: saleOf(a as unknown as CoreAsset),
          }
        : null;
    })
    .filter((x): x is LicenseAsset => x !== null);
}

export async function listLicenses(): Promise<LicenseAsset[]> {
  "use cache";
  cacheLife("seconds");
  return readLicenses();
}

/** Uncached count, for enforcing a strategy's licence supply at sale time. */
export async function licensesSoldNow(strategy: string): Promise<number> {
  return (await readLicenses(true)).filter((l) => l.strategyAddress === strategy).length;
}

/** Does this wallet hold a valid licence of the strategy right now (uncached)? */
export async function holdsLicense(wallet: string, strategy: string): Promise<boolean> {
  return (await readLicenses(true)).some((l) => l.owner === wallet && l.strategyAddress === strategy);
}

export async function getStrategyAttrs(address: string): Promise<{
  creator: string;
  owner: string;
  name: string;
  listing: StrategyAsset["listing"];
  sale: StrategyAsset["sale"];
} | null> {
  try {
    const a = (await fetchAsset(umi(), publicKey(address))) as unknown as CoreAsset;
    if (!hasPrefix(a.name, STRATEGY_PREFIXES)) return null;
    return {
      creator: a.updateAuthority.address?.toString() ?? "",
      owner: a.owner.toString(),
      name: stripPrefix(a.name, STRATEGY_PREFIXES),
      listing: listingOf(a),
      sale: saleOf(a),
    };
  } catch {
    return null;
  }
}
