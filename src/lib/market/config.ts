// Marketplace settings, safe for the browser. All amounts are devnet SOL.
import { conditionCount } from "../strategy/custom";
import { TF_SECONDS, type Strategy } from "../strategy/types";

// Fees (mint, listing, Pro Pass) go to the marketplace key itself: one server-held address that is
// both the treasury and the Transfer Delegate of listed strategies. Pages get it from the server.

/** Marketplace fee on a listing (licence price), taken at mint as part of the mint fee. */
export const LISTING_FEE_PCT = 2;
export const MAX_PRICE_SOL = 1000;
/** Resale (secondary market): royalty to the strategy's author and the marketplace fee, both % of the price. */
export const ROYALTY_PCT = 5;
export const RESALE_FEE_PCT = 2;
/** Licences per strategy: 0 = unlimited. */
export const MAX_SUPPLY = 10000;

/** Pro Pass: unlocks the full "Find best settings" search. */
export const PASS_PRICE_SOL = 0.1;
export { PASS_PREFIX, PASS_PREFIXES } from "../solana/config";
/** Free wallets: searches per UTC day, and how many results they see. */
export const FREE_SEARCHES_PER_DAY = 1;
export const FREE_RESULTS = 1;

const BASE_FEE = 0.005;
const PER_1000_CANDLES = 0.004;
const PER_CONDITION = 0.001;
const MAX_DATA_FEE = 0.05;

/** Candles a strategy's backtest uses: its period over its timeframe, or the legacy 1000. */
export function candlesFor(s: Pick<Strategy, "tf" | "days">): number {
  return s.days ? Math.min(9000, Math.ceil((s.days * 86400) / TF_SECONDS[s.tf])) : 1000;
}

export interface MintFee {
  candles: number;
  dataSol: number;
  listingSol: number;
  totalSol: number;
}

/** Mint fee: data fee by complexity (candles + custom conditions) plus a listing fee on the asking price. */
export function mintFee(s: Pick<Strategy, "tf" | "days" | "custom">, priceSol: number): MintFee {
  const candles = candlesFor(s);
  const dataSol = Math.min(
    MAX_DATA_FEE,
    BASE_FEE + (PER_1000_CANDLES * candles) / 1000 + PER_CONDITION * conditionCount(s.custom),
  );
  const listingSol = priceSol > 0 ? (priceSol * LISTING_FEE_PCT) / 100 : 0;
  const round = (x: number) => Math.round(x * 1e6) / 1e6;
  return { candles, dataSol: round(dataSol), listingSol: round(listingSol), totalSol: round(dataSol + listingSol) };
}

export const fmtSol = (n: number) => `${n.toLocaleString("en-US", { maximumFractionDigits: 4 })} SOL`;

/** On-chain `price_sol` of a strategy that gives licences away (one per wallet, within the supply). */
export const FREE_PRICE = "free";
/** A licence price for display: 0 is a free licence. */
export const fmtLicence = (n: number) => (n > 0 ? fmtSol(n) : "Free");
