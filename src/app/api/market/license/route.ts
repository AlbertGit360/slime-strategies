import { generateSigner, publicKey, transactionBuilder } from "@metaplex-foundation/umi";
import { create } from "@metaplex-foundation/mpl-core";
import { PublicKey } from "@solana/web3.js";
import { LICENSE_PREFIX, licenseUri } from "@/lib/solana/config";
import { getStrategyAttrs, holdsLicense, licensesSoldNow } from "@/lib/solana/registry";
import { marketAuthority, marketSigner } from "@/lib/market/authority";
import { toLamports, transferSolIx } from "@/lib/market/sol";
import { toResponse, umiFor } from "@/lib/market/sale";
import { cleanName } from "@/lib/solana/names";

// POST /api/market/license { strategy, buyer } -> { tx } a licence sale for the buyer to sign.
// One atomic transaction: the buyer pays the licence price to the holder of the strategy (nothing for a
// free licence: one per wallet, within the supply) and a new licence NFT is minted to the buyer, with the
// marketplace key as its update authority. The server signs as that authority (and as the new asset),
// after checking the price and the remaining supply.
export async function POST(req: Request) {
  let strategy: string, buyer: string;
  try {
    const b = await req.json();
    strategy = new PublicKey(String(b.strategy)).toBase58();
    buyer = new PublicKey(String(b.buyer)).toBase58();
  } catch {
    return Response.json({ error: "bad request" }, { status: 400 });
  }
  const s = await getStrategyAttrs(strategy);
  if (!s) return Response.json({ error: "Strategy not found" }, { status: 404 });
  const l = s.listing;
  if (l?.kind !== "license") return Response.json({ error: "This strategy does not sell licences" }, { status: 409 });
  if (buyer === s.owner) return Response.json({ error: "You hold this strategy" }, { status: 409 });
  if (await holdsLicense(buyer, strategy))
    return Response.json({ error: "You already hold a licence of this strategy" }, { status: 409 });
  const sold = await licensesSoldNow(strategy);
  if (l.supply !== null && sold >= l.supply) return Response.json({ error: "Sold out" }, { status: 409 });

  const { umi, user: buyerSigner } = umiFor(buyer);
  const market = marketSigner(umi);
  const asset = generateSigner(umi);
  const name = `${LICENSE_PREFIX}${cleanName(s.name)} #${sold + 1}`.slice(0, 32);
  const pay = transactionBuilder().add({
    instruction: transferSolIx(buyerSigner, s.owner, toLamports(l.priceSol)),
    signers: [buyerSigner],
    bytesCreatedOnChain: 0,
  });
  const builder = (l.priceSol > 0 ? pay : transactionBuilder()).add(
    create(umi, {
      asset,
      name,
      uri: licenseUri(new URL(req.url).origin, strategy),
      owner: publicKey(buyer),
      updateAuthority: publicKey(marketAuthority()),
      authority: market,
      payer: buyerSigner,
    }),
  );
  return toResponse(umi, builder, buyerSigner, {
    license: asset.publicKey.toString(),
    priceSol: l.priceSol,
    number: sold + 1,
  });
}
