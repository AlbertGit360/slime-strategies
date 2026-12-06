import { createPublicKey, verify } from "node:crypto";
import { PublicKey } from "@solana/web3.js";
import { getStrategyRaw, holdsLicense } from "@/lib/solana/registry";
import { unseal } from "@/lib/strategy/sealed";
import { decodeStrategy } from "@/lib/strategy/codec";
import { revealMessage } from "@/lib/strategy/reveal";

// POST /api/reveal { address, time, signature }
// The holder of a private strategy NFT signs a short message with their wallet; if the signer owns
// the NFT or a licence of it right now, the server returns the rules and the salt so the commitment can be checked.
const SPKI_ED25519 = Buffer.from("302a300506032b6570032100", "hex");
const MAX_AGE = 5 * 60;

export async function POST(req: Request) {
  let address: string, time: number, signature: Buffer, wallet: string | null;
  try {
    const b = await req.json();
    address = new PublicKey(String(b.address)).toBase58();
    time = Number(b.time);
    signature = Buffer.from(String(b.signature), "base64");
    wallet = b.wallet ? new PublicKey(String(b.wallet)).toBase58() : null;
  } catch {
    return Response.json({ error: "bad request" }, { status: 400 });
  }
  if (!Number.isFinite(time) || Math.abs(Date.now() / 1000 - time) > MAX_AGE || signature.length !== 64)
    return Response.json({ error: "Signature expired, try again" }, { status: 400 });

  const asset = await getStrategyRaw(address);
  if (!asset || asset.uri.kind !== "p") return Response.json({ error: "Not a private strategy" }, { status: 404 });

  // The signer is the holder, or (when a wallet is given) a wallet that holds a licence of the strategy.
  const signer = new PublicKey(wallet ?? asset.owner);
  const key = createPublicKey({ key: Buffer.concat([SPKI_ED25519, signer.toBuffer()]), format: "der", type: "spki" });
  const ok = verify(null, Buffer.from(revealMessage(address, time)), key, signature);
  const allowed = ok && (signer.toBase58() === asset.owner || (await holdsLicense(signer.toBase58(), address)));
  if (!allowed)
    return Response.json({ error: "Only the holder of this NFT or of a licence can reveal its rules" }, { status: 403 });

  try {
    const { code, salt } = unseal(asset.uri.commit, asset.uri.sealed);
    return Response.json({ code, salt, commit: asset.uri.commit, strategy: decodeStrategy(code, asset.name) });
  } catch {
    return Response.json({ error: "Could not open the sealed rules" }, { status: 500 });
  }
}
