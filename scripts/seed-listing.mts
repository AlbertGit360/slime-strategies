// Mint a listed test strategy from a separate "seller" wallet, the same way the site does,
// so the marketplace buy flow can be tested from another wallet.
// Usage: npx tsx scripts/seed-listing.mts [site] [priceSol]
// The seller keypair is kept in scripts/.seller-keypair.json (git-ignored). It needs ~0.1 devnet SOL.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import { createSignerFromKeypair, generateSigner, keypairIdentity, publicKey, sol } from "@metaplex-foundation/umi";
import { create, mplCore } from "@metaplex-foundation/mpl-core";
import { base58 } from "@metaplex-foundation/umi/serializers";
import { encodeStrategy } from "../src/lib/strategy/codec";
import { mintFee } from "../src/lib/market/config";
import { toLamports, transferSolIx } from "../src/lib/market/sol";
import { STRATEGY_PREFIX, SOLANA_RPC, strategyUri, explorerAddress } from "../src/lib/solana/config";
import type { Strategy } from "../src/lib/strategy/types";

const SITE = process.argv[2] || "https://slime-strategies.vercel.app";
const PRICE = Number(process.argv[3] || 0.05);
const SUPPLY = Math.max(0, Math.floor(Number(process.argv[4] ?? 10))); // licences for sale, 0 = unlimited
const KEYFILE = "scripts/.seller-keypair.json";

const umi = createUmi(SOLANA_RPC).use(mplCore());
let secret: Uint8Array;
if (existsSync(KEYFILE)) secret = Uint8Array.from(JSON.parse(readFileSync(KEYFILE, "utf8")));
else {
  secret = umi.eddsa.generateKeypair().secretKey;
  writeFileSync(KEYFILE, JSON.stringify(Array.from(secret)));
}
const kp = umi.eddsa.createKeypairFromSecretKey(secret);
umi.use(keypairIdentity(kp));
const me = createSignerFromKeypair(umi, kp);
console.log("Seller wallet:", kp.publicKey.toString());

let bal = await umi.rpc.getBalance(kp.publicKey);
if (Number(bal.basisPoints) < 0.08e9) {
  console.log("Requesting a devnet airdrop of 1 SOL…");
  try {
    await umi.rpc.airdrop(kp.publicKey, sol(1));
    bal = await umi.rpc.getBalance(kp.publicKey);
  } catch (e) {
    console.log("Airdrop failed:", (e as Error).message.slice(0, 120));
  }
}
console.log("Balance:", Number(bal.basisPoints) / 1e9, "SOL");
if (Number(bal.basisPoints) < 0.08e9) {
  console.log(
    `\nNot enough SOL. Send 0.2 devnet SOL to ${kp.publicKey} (Phantom on devnet, or faucet.solana.com) and run again.`,
  );
  process.exit(1);
}

const get = async (path: string) => {
  const r = await fetch(SITE + path);
  const j = await r.json();
  if (!r.ok) throw new Error(`${path}: ${j.error ?? r.status}`);
  return j;
};
const { authority } = await get("/api/market/config");
const { major } = await get("/api/pools");
const pool = major.find((p: { name: string }) => /^SOL \/ USDC/i.test(p.name)) ?? major[0];
console.log("Pool:", pool.name, pool.dex, pool.address);

// Best settings on 90 days of this pool (the free search: top result).
const days = 90;
const t = await get(`/api/tune?pool=${pool.address}&fee=0.3&days=${days}`);
const best = t.results[0];
if (!best) throw new Error("no setting with 3+ trades on this pool");
console.log(
  `Best: ${best.template} ${best.tf} return ${best.returnPct.toFixed(1)}% win ${best.winRatePct?.toFixed(0)}% DD ${best.maxDrawdownPct.toFixed(1)}%`,
);

const s: Strategy = {
  v: 1,
  name: "",
  template: best.template,
  pool: pool.address,
  tf: best.tf,
  feePct: 0.3,
  params: best.params,
  days,
};
const code = encodeStrategy(s);
const fee = mintFee(s, PRICE);
const name = `SOL ${best.template} ${best.tf}`.slice(0, 24);
const asset = generateSigner(umi);
const res = await create(umi, {
  asset,
  name: STRATEGY_PREFIX + name,
  uri: strategyUri(SITE, code),
  plugins: [
    {
      type: "Attributes",
      attributeList: [
        { key: "price_sol", value: String(PRICE) },
        { key: "supply", value: String(SUPPLY) },
      ],
      // The marketplace key manages the terms for whoever holds the original (see /api/market/terms).
      authority: { type: "Address", address: publicKey(authority) },
    },
  ],
})
  .add({ instruction: transferSolIx(me, authority, toLamports(fee.totalSol)), signers: [me], bytesCreatedOnChain: 0 })
  .sendAndConfirm(umi, { confirm: { commitment: "confirmed" } });

console.log(`\nMinted "${name}" selling ${SUPPLY || "unlimited"} licences at ${PRICE} SOL (mint fee ${fee.totalSol} SOL)`);
console.log("tx:", base58.deserialize(res.signature)[0]);
console.log("Strategy:", `${SITE}/s/${asset.publicKey}`);
console.log("Explorer:", explorerAddress(asset.publicKey.toString()));
