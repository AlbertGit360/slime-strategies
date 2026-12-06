// Public Solana settings (safe for the browser). The app runs on devnet: no real money moves.
export const SOLANA_CLUSTER = "devnet";
export const SOLANA_RPC = process.env.NEXT_PUBLIC_SOLANA_RPC || "https://api.devnet.solana.com";

// Asset names start with these prefixes so the gallery can find them on-chain with one
// getProgramAccounts query on the Metaplex Core program (name bytes start at offset 70
// when the update authority is an address).
export const STRATEGY_PREFIX = "SlimeStrat: ";
export const RUN_PREFIX = "SlimeRun: ";
export const LICENSE_PREFIX = "SlimeLic: ";
export const NAME_OFFSET = 70;
export const MAX_NAME = 24;

export const explorerAddress = (a: string) => `https://explorer.solana.com/address/${a}?cluster=${SOLANA_CLUSTER}`;
export const explorerTx = (sig: string) => `https://explorer.solana.com/tx/${sig}?cluster=${SOLANA_CLUSTER}`;

/** Metadata URIs. The last path segment carries the data, so they work on any host. */
export const strategyUri = (origin: string, code: string) => `${origin}/api/meta/s/${code}`;
/** Private strategy: a public commitment to the rules plus the rules sealed with the server key. */
export const privateStrategyUri = (origin: string, commit: string, sealed: string) => `${origin}/api/meta/p/${commit}.${sealed}`;
export const licenseUri = (origin: string, strategyAsset: string) => `${origin}/api/meta/l/${strategyAsset}`;
export const passUri = (origin: string) => `${origin}/api/meta/pass`;
export const runUri = (origin: string, strategyAsset: string) => `${origin}/api/meta/r/${strategyAsset}`;

export type ParsedUri =
  | { kind: "s"; code: string }
  | { kind: "p"; commit: string; sealed: string }
  | { kind: "r"; strategy: string }
  | { kind: "l"; strategy: string };

export function parseUri(uri: string): ParsedUri | null {
  const p = uri.match(/\/api\/meta\/p\/([A-Za-z0-9_-]{43})\.([A-Za-z0-9_-]+)(?:[?#].*)?$/);
  if (p) return { kind: "p", commit: p[1], sealed: p[2] };
  const m = uri.match(/\/api\/meta\/(s|r|l)\/([A-Za-z0-9_-]+)(?:[?#].*)?$/);
  if (!m) return null;
  return m[1] === "s" ? { kind: "s", code: m[2] } : { kind: m[1] as "r" | "l", strategy: m[2] };
}
