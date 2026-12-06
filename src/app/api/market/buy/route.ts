import { createUmi } from "@metaplex-foundation/umi-bundle-defaults";
import { createNoopSigner, publicKey, signerPayer, transactionBuilder } from "@metaplex-foundation/umi";
import { fetchAsset, mplCore, transfer } from "@metaplex-foundation/mpl-core";
import { PublicKey } from "@solana/web3.js";
import { SOLANA_RPC, STRATEGY_PREFIX } from "@/lib/solana/config";
import { marketAuthority, marketSigner } from "@/lib/market/authority";
import { toLamports, transferSolIx } from "@/lib/market/sol";

// POST /api/market/buy { asset, buyer } -> { tx } a sale transaction for the buyer to sign.
// One atomic transaction: the buyer pays the asking price to the current owner, and the
// marketplace key (the NFT's Transfer Delegate) moves the NFT to the buyer. The server signs
// only its part; any change to the transaction by the buyer invalidates that signature.
export async function POST(req: Request) {
  let asset: string, buyer: string;
  try {
    const b = await req.json();
    asset = new PublicKey(String(b.asset)).toBase58();
    buyer = new PublicKey(String(b.buyer)).toBase58();
  } catch {
    return Response.json({ error: "bad request" }, { status: 400 });
  }
  const buyerSigner = createNoopSigner(publicKey(buyer));
  const umi = createUmi(SOLANA_RPC).use(mplCore()).use(signerPayer(buyerSigner));
  let a;
  try {
    a = await fetchAsset(umi, publicKey(asset));
  } catch {
    return Response.json({ error: "Strategy NFT not found" }, { status: 404 });
  }
  if (!a.name.startsWith(STRATEGY_PREFIX)) return Response.json({ error: "Not a strategy NFT" }, { status: 400 });
  const d = a.transferDelegate?.authority;
  const price = Number(a.attributes?.attributeList.find((x) => x.key === "price_sol")?.value);
  if (d?.type !== "Address" || d.address?.toString() !== marketAuthority() || !(price > 0))
    return Response.json({ error: "This strategy is not for sale" }, { status: 409 });
  if (a.owner.toString() === buyer) return Response.json({ error: "You already own this strategy" }, { status: 409 });

  const delegate = marketSigner(umi);
  const builder = transactionBuilder()
    .add({ instruction: transferSolIx(buyerSigner, a.owner.toString(), toLamports(price)), signers: [buyerSigner], bytesCreatedOnChain: 0 })
    .add(transfer(umi, { asset: a, newOwner: publicKey(buyer), authority: delegate, payer: buyerSigner }))
    .setFeePayer(buyerSigner);
  const bh = await umi.rpc.getLatestBlockhash({ commitment: "confirmed" });
  const tx = await builder.setBlockhash(bh).buildAndSign(umi);
  return Response.json({
    tx: Buffer.from(umi.transactions.serialize(tx)).toString("base64"),
    blockhash: bh.blockhash,
    lastValidBlockHeight: bh.lastValidBlockHeight,
    priceSol: price,
    seller: a.owner.toString(),
  });
}
