// Public Solana settings (safe for the browser). The app runs on devnet: no real money moves.
export const SOLANA_CLUSTER = "devnet";
export const SOLANA_RPC = process.env.NEXT_PUBLIC_SOLANA_RPC || "https://api.devnet.solana.com";

// Asset names start with these prefixes so the gallery can find them on-chain with one
// getProgramAccounts query on the Metaplex Core program (name bytes start at offset 70
// when the update authority is an address).
// The first prefix of each list is the one new assets get. The others are read-only legacy
// prefixes of assets minted before the rename to StratMint: names on-chain cannot be changed,
// so the app keeps finding them.
export const STRATEGY_PREFIXES = ["StratMint: ", "SlimeStrat: "] as const;

/**
 * Test strategies minted while the marketplace was being built. They stay valid on-chain, their pages,
 * licences and runs keep working, and their holders still see them in My wallet; they are only kept off
 * the leaderboard and the marketplace.
 */
export const HIDDEN_STRATEGIES = new Set([
  "2tpWCmqdHTWiooa28qww6jvYuGL72kso7Q1CnoJZvCUr", // Test Breakout
  "2wFzgLecQM3Hhg5E4cz3HZY5T74S5BcmeGgWvNJUELy8", // SOL TEST new logo
  "8GqY76KvMrgg2oUNRZiHD3o5zPUWZV4EJJyzszShssgr", // SPCX test Privat
  "8YhoDavDmxScyB1a63ruf4WVU6TrTLXJW9MGGxhQNnai", // ZEC TEST
  "ACcdt4qpdkp1cpNmmFW4URUnKnf68caRR7UsQNdJNVcS", // Free promo DCA
  "DSb5tZ2k3vTKi1kRfMVjrsHVKE8wNnmCsANSdP7ZnhZj", // SOL DCA
  "DmN9ghjAVDz49bunthLTtsuwFfoGyz6EyQLWLXo2HXYQ", // SOL dip 1h
  "E7uuusveNaZos2RNWSi4Eb3yWmn383qUtSyyTT5j2XHz", // SOL dip 1h
  "H9UbDLFHVb6YU3YBxDFCxTsZx1XpVEv1sx7g5UjdV2Gs", // CLAUDIA test DCA
]);
export const RUN_PREFIXES = ["StratRun: ", "SlimeRun: "] as const;
export const LICENSE_PREFIXES = ["StratLic: ", "SlimeLic: "] as const;
export const PASS_PREFIXES = ["StratPass: ", "SlimePass: "] as const;
export const STRATEGY_PREFIX = STRATEGY_PREFIXES[0];
export const RUN_PREFIX = RUN_PREFIXES[0];
export const LICENSE_PREFIX = LICENSE_PREFIXES[0];
export const PASS_PREFIX = PASS_PREFIXES[0];
export type Prefixes = readonly string[];
export const hasPrefix = (name: string, prefixes: Prefixes) => prefixes.some((p) => name.startsWith(p));
/** The name without its prefix (any of the list), or the name unchanged if it has none. */
export const stripPrefix = (name: string, prefixes: Prefixes) => {
  const p = prefixes.find((x) => name.startsWith(x));
  return p ? name.slice(p.length) : name;
};
export const NAME_OFFSET = 70;
export const MAX_NAME = 24;

export const explorerAddress = (a: string) => `https://explorer.solana.com/address/${a}?cluster=${SOLANA_CLUSTER}`;
export const explorerTx = (sig: string) => `https://explorer.solana.com/tx/${sig}?cluster=${SOLANA_CLUSTER}`;

/** Metadata URIs. The last path segment carries the data, so they work on any host. */
export const strategyUri = (origin: string, code: string) => `${origin}/api/meta/s/${code}`;
/** Private strategy: a public commitment to the rules plus the rules sealed with the server key. */
export const privateStrategyUri = (origin: string, commit: string, sealed: string) =>
  `${origin}/api/meta/p/${commit}.${sealed}`;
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
