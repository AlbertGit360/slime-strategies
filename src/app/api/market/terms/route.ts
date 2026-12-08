import { publicKey } from "@metaplex-foundation/umi";
import { fetchAsset, type AssetV1 } from "@metaplex-foundation/mpl-core";
import { PublicKey } from "@solana/web3.js";
import { hasPrefix, parseUri, STRATEGY_PREFIXES } from "@/lib/solana/config";
import { FREE_PRICE, MAX_PRICE_SOL, MAX_SUPPLY } from "@/lib/market/config";
import { attrAuthority, attrMap, fmtPrice, setAttrs, toResponse, umiFor } from "@/lib/market/sale";

// POST /api/market/terms { asset, owner, priceSol, supply } -> { tx } set the licence price and supply
// of a strategy (priceSol 0 stops sales; free: true gives licences away). Only its current holder can: the rights to sell licences and
// receive their payments move with the original NFT.
export async function POST(req: Request) {
  let asset: string, owner: string, priceSol: number, supply: number, free: boolean;
  try {
    const b = await req.json();
    asset = new PublicKey(String(b.asset)).toBase58();
    owner = new PublicKey(String(b.owner)).toBase58();
    priceSol = Number(b.priceSol);
    supply = Math.floor(Number(b.supply ?? 0));
    free = b.free === true;
    if (!(priceSol >= 0 && priceSol <= MAX_PRICE_SOL && supply >= 0 && supply <= MAX_SUPPLY)) throw new Error();
  } catch {
    return Response.json({ error: "Check the price and the supply" }, { status: 400 });
  }
  const { umi, user } = umiFor(owner);
  let a: AssetV1;
  try {
    a = await fetchAsset(umi, publicKey(asset));
  } catch {
    return Response.json({ error: "Strategy not found" }, { status: 404 });
  }
  const uri = parseUri(a.uri);
  if (!hasPrefix(a.name, STRATEGY_PREFIXES) || (uri?.kind !== "s" && uri?.kind !== "p"))
    return Response.json({ error: "Not a strategy NFT" }, { status: 400 });
  if (a.owner.toString() !== owner)
    return Response.json({ error: "Only the holder of the strategy can change it" }, { status: 403 });
  const authority = attrAuthority(umi, a, user);
  if (!authority)
    return Response.json(
      { error: "This strategy was minted before resale existed: only its author can change it" },
      { status: 409 },
    );
  const attrs = attrMap(a);
  attrs.set("price_sol", free ? FREE_PRICE : fmtPrice(priceSol));
  attrs.set("supply", String(supply));
  return toResponse(umi, setAttrs(umi, a, attrs, authority), user, { priceSol: free ? 0 : priceSol, supply, free });
}
