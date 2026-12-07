import { publicKey, transactionBuilder } from "@metaplex-foundation/umi";
import { fetchAsset, transfer, type AssetV1 } from "@metaplex-foundation/mpl-core";
import { PublicKey } from "@solana/web3.js";
import { hasPrefix, LICENSE_PREFIXES, parseUri, STRATEGY_PREFIXES } from "@/lib/solana/config";
import { holdsLicense, saleOf } from "@/lib/solana/registry";
import { marketAuthority, marketSigner } from "@/lib/market/authority";
import { RESALE_FEE_PCT, ROYALTY_PCT } from "@/lib/market/config";
import { toLamports, transferSolIx } from "@/lib/market/sol";
import { toResponse, umiFor } from "@/lib/market/sale";

// POST /api/market/buy { asset, buyer } -> { tx } a resale for the buyer to sign: an original strategy
// NFT or a licence that its holder put on sale. One atomic transaction: the buyer pays the price,
// split between the seller, the strategy's author (royalty) and the marketplace, and the marketplace
// key (the asset's Transfer Delegate) moves the NFT to the buyer. The server signs only its part.
export async function POST(req: Request) {
  let asset: string, buyer: string;
  try {
    const b = await req.json();
    asset = new PublicKey(String(b.asset)).toBase58();
    buyer = new PublicKey(String(b.buyer)).toBase58();
  } catch {
    return Response.json({ error: "bad request" }, { status: 400 });
  }
  const { umi, user } = umiFor(buyer);
  let a: AssetV1;
  try {
    a = await fetchAsset(umi, publicKey(asset));
  } catch {
    return Response.json({ error: "NFT not found" }, { status: 404 });
  }
  const uri = parseUri(a.uri);
  let author: string;
  if (hasPrefix(a.name, STRATEGY_PREFIXES) && (uri?.kind === "s" || uri?.kind === "p")) {
    author = a.updateAuthority.address?.toString() ?? "";
  } else if (
    hasPrefix(a.name, LICENSE_PREFIXES) &&
    uri?.kind === "l" &&
    a.updateAuthority.address?.toString() === marketAuthority()
  ) {
    try {
      author = (await fetchAsset(umi, publicKey(uri.strategy))).updateAuthority.address?.toString() ?? "";
    } catch {
      return Response.json({ error: "Strategy of this licence not found" }, { status: 404 });
    }
    if (await holdsLicense(buyer, uri.strategy))
      return Response.json({ error: "You already hold a licence of this strategy" }, { status: 409 });
  } else return Response.json({ error: "Not a strategy or licence NFT" }, { status: 400 });

  const sale = saleOf(a as never);
  if (!sale) return Response.json({ error: "This NFT is not for sale" }, { status: 409 });
  const seller = a.owner.toString();
  if (seller === buyer) return Response.json({ error: "You already own this NFT" }, { status: 409 });

  const total = toLamports(sale.priceSol);
  const pct = (n: number) => (total * BigInt(n)) / BigInt(100);
  const royalty = author && author !== seller ? pct(ROYALTY_PCT) : BigInt(0);
  const fee = pct(RESALE_FEE_PCT);
  const pay = (to: string, lamports: bigint) =>
    lamports > BigInt(0) ? [{ instruction: transferSolIx(user, to, lamports), signers: [user], bytesCreatedOnChain: 0 }] : [];
  const builder = transactionBuilder()
    .add([...pay(seller, total - royalty - fee), ...pay(author, royalty), ...pay(marketAuthority(), fee)])
    .add(transfer(umi, { asset: a, newOwner: publicKey(buyer), authority: marketSigner(umi), payer: user }));
  return toResponse(umi, builder, user, {
    priceSol: sale.priceSol,
    seller,
    royaltySol: Number(royalty) / 1e9,
    feeSol: Number(fee) / 1e9,
  });
}
