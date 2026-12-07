import { publicKey, transactionBuilder } from "@metaplex-foundation/umi";
import { addPlugin, approvePluginAuthority, fetchAsset, type AssetV1 } from "@metaplex-foundation/mpl-core";
import { PublicKey } from "@solana/web3.js";
import { hasPrefix, LICENSE_PREFIXES, parseUri, STRATEGY_PREFIXES } from "@/lib/solana/config";
import { marketAuthority } from "@/lib/market/authority";
import { MAX_PRICE_SOL } from "@/lib/market/config";
import { attrAuthority, attrMap, fmtPrice, setAttrs, toResponse, umiFor } from "@/lib/market/sale";

// POST /api/market/list { asset, seller, priceSol } -> { tx } put an original strategy or a licence on
// resale. The holder makes the marketplace key the asset's Transfer Delegate and the asking price is
// written to its `resale_sol` attribute. No escrow: the NFT stays in the holder's wallet until sold.
// Taking it off sale is a plain Transfer Delegate revoke, signed by the holder in the browser.
export async function POST(req: Request) {
  let asset: string, seller: string, priceSol: number;
  try {
    const b = await req.json();
    asset = new PublicKey(String(b.asset)).toBase58();
    seller = new PublicKey(String(b.seller)).toBase58();
    priceSol = Number(b.priceSol);
    if (!(priceSol > 0 && priceSol <= MAX_PRICE_SOL)) throw new Error();
  } catch {
    return Response.json({ error: `Set a price between 0 and ${MAX_PRICE_SOL} SOL` }, { status: 400 });
  }
  const { umi, user } = umiFor(seller);
  let a: AssetV1;
  try {
    a = await fetchAsset(umi, publicKey(asset));
  } catch {
    return Response.json({ error: "NFT not found" }, { status: 404 });
  }
  const uri = parseUri(a.uri);
  const ok =
    (hasPrefix(a.name, STRATEGY_PREFIXES) && (uri?.kind === "s" || uri?.kind === "p")) ||
    (hasPrefix(a.name, LICENSE_PREFIXES) && uri?.kind === "l" && a.updateAuthority.address?.toString() === marketAuthority());
  if (!ok) return Response.json({ error: "Not a strategy or licence NFT" }, { status: 400 });
  if (a.owner.toString() !== seller) return Response.json({ error: "Only the holder can sell this NFT" }, { status: 403 });

  const authority = attrAuthority(umi, a, user);
  if (!authority)
    return Response.json(
      { error: "This strategy was minted before resale existed: only its author can set prices on it" },
      { status: 409 },
    );
  const market = { type: "Address" as const, address: publicKey(marketAuthority()) };
  let builder = transactionBuilder();
  const d = a.transferDelegate?.authority;
  if (!a.transferDelegate)
    builder = builder.add(
      addPlugin(umi, { asset: a.publicKey, plugin: { type: "TransferDelegate", authority: market }, authority: user }),
    );
  else if (d?.type !== "Address" || d.address?.toString() !== marketAuthority())
    builder = builder.add(
      approvePluginAuthority(umi, {
        asset: a.publicKey,
        plugin: { type: "TransferDelegate" },
        newAuthority: market,
        authority: user,
      }),
    );
  const attrs = attrMap(a);
  attrs.set("resale_sol", fmtPrice(priceSol));
  builder = builder.add(setAttrs(umi, a, attrs, authority));
  return toResponse(umi, builder, user, { priceSol });
}
