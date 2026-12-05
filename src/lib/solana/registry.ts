import "server-only";
import { cacheLife } from "next/cache";
import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import { publicKey } from "@metaplex-foundation/umi";
import { fetchAsset, getAssetV1GpaBuilder, Key, mplCore } from "@metaplex-foundation/mpl-core";
import { Connection, PublicKey } from "@solana/web3.js";
import { decodeStrategy } from "../strategy/codec";
import { unseal } from "../strategy/sealed";
import type { Strategy } from "../strategy/types";
import { NAME_OFFSET, parseUri, type ParsedUri, RUN_PREFIX, SOLANA_RPC, STRATEGY_PREFIX } from "./config";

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
}

export interface RunAsset {
  address: string;
  owner: string;
  strategyAddress: string;
  name: string;
}

function toStrategy(a: { publicKey: string; owner: string; name: string; uri: string; updateAuthority: { address?: string } }): StrategyAsset | null {
  if (!a.name.startsWith(STRATEGY_PREFIX)) return null;
  const u = parseUri(a.uri);
  if (!u || u.kind === "r") return null;
  try {
    const code = u.kind === "s" ? u.code : unseal(u.commit, u.sealed).code;
    return {
      address: a.publicKey,
      owner: a.owner,
      creator: a.updateAuthority.address ?? "",
      strategy: decodeStrategy(code, a.name.slice(STRATEGY_PREFIX.length)),
      code,
      private: u.kind === "p",
      commit: u.kind === "p" ? u.commit : null,
    };
  } catch {
    return null; // not our format, or sealed with another key
  }
}

function toRun(a: { publicKey: string; owner: string; name: string; uri: string }): RunAsset | null {
  if (!a.name.startsWith(RUN_PREFIX)) return null;
  const u = parseUri(a.uri);
  if (!u || u.kind !== "r") return null;
  return { address: a.publicKey, owner: a.owner, strategyAddress: u.strategy, name: a.name.slice(RUN_PREFIX.length) };
}

async function byPrefix(prefix: string) {
  return getAssetV1GpaBuilder(umi())
    .whereField("key", Key.AssetV1)
    .where(NAME_OFFSET, new TextEncoder().encode(prefix))
    .getDeserialized();
}

export async function listStrategies(): Promise<StrategyAsset[]> {
  "use cache";
  cacheLife("seconds");
  const assets = await byPrefix(STRATEGY_PREFIX);
  return assets.map((a) => toStrategy(a)).filter((x): x is StrategyAsset => x !== null);
}

export async function listRuns(): Promise<RunAsset[]> {
  "use cache";
  cacheLife("seconds");
  const assets = await byPrefix(RUN_PREFIX);
  return assets.map((a) => toRun(a)).filter((x): x is RunAsset => x !== null);
}

export async function getStrategy(address: string): Promise<StrategyAsset | null> {
  try {
    return toStrategy(await fetchAsset(umi(), publicKey(address)));
  } catch {
    return null;
  }
}

/** Owner, name and parsed URI of a strategy NFT, read fresh from the chain (no cache). */
export async function getStrategyRaw(address: string): Promise<{ owner: string; name: string; uri: ParsedUri } | null> {
  try {
    const a = await fetchAsset(umi(), publicKey(address));
    const uri = parseUri(a.uri);
    if (!a.name.startsWith(STRATEGY_PREFIX) || !uri) return null;
    return { owner: a.owner, name: a.name.slice(STRATEGY_PREFIX.length), uri };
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
