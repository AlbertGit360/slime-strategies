import "server-only";
import { cacheLife } from "next/cache";
import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import { publicKey } from "@metaplex-foundation/umi";
import { fetchAsset, getAssetV1GpaBuilder, Key, mplCore } from "@metaplex-foundation/mpl-core";
import { Connection, PublicKey } from "@solana/web3.js";
import { decodeStrategy } from "../strategy/codec";
import type { Strategy } from "../strategy/types";
import { NAME_OFFSET, parseUri, RUN_PREFIX, SOLANA_RPC, STRATEGY_PREFIX } from "./config";

const umi = () => createUmi(SOLANA_RPC).use(mplCore());

export interface StrategyAsset {
  address: string;
  owner: string;
  creator: string;
  strategy: Strategy;
  code: string;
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
  if (!u || u.kind !== "s") return null;
  try {
    return {
      address: a.publicKey,
      owner: a.owner,
      creator: a.updateAuthority.address ?? "",
      strategy: decodeStrategy(u.code, a.name.slice(STRATEGY_PREFIX.length)),
      code: u.code,
    };
  } catch {
    return null; // someone else's asset with our prefix but not our format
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
