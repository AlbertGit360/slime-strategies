import { createPublicKey, verify } from "node:crypto";
import { PublicKey } from "@solana/web3.js";
import { getStrategyRaw } from "@/lib/solana/registry";
import { unseal } from "@/lib/strategy/sealed";
import { decodeStrategy } from "@/lib/strategy/codec";
import { revealMessage } from "@/lib/strategy/reveal";

// POST /api/reveal { address, time, signature }
// The holder of a private strategy NFT signs a short message with their wallet; if the signer owns
// the NFT right now, the server returns the rules and the salt so the commitment can be checked.
const SPKI_ED25519 = Buffer.from("302a300506032b6570032100", "hex");
const MAX_AGE = 5 * 60;

export async function POST(req: Request) {
  let address: string, time: number, signature: Buffer;
  try {
    const b = await req.json();
    address = new PublicKey(String(b.address)).toBase58();
    time = Number(b.time);
    signature = Buffer.from(String(b.signature), "base64");
  } catch {
    return Response.json({ error: "bad request" }, { status: 400 });
  }
  if (!Number.isFinite(time) || Math.abs(Date.now() / 1000 - time) > MAX_AGE || signature.length !== 64)
    return Response.json({ error: "Signature expired, try again" }, { status: 400 });

  const asset = await getStrategyRaw(address);
  if (!asset || asset.uri.kind !== "p") return Response.json({ error: "Not a private strategy" }, { status: 404 });

  const owner = new PublicKey(asset.owner);
  const key = createPublicKey({ key: Buffer.concat([SPKI_ED25519, owner.toBuffer()]), format: "der", type: "spki" });
  const ok = verify(null, Buffer.from(revealMessage(address, time)), key, signature);
  if (!ok) return Response.json({ error: "Only the current holder of this NFT can reveal its rules" }, { status: 403 });

  try {
    const { code, salt } = unseal(asset.uri.commit, asset.uri.sealed);
    return Response.json({ code, salt, commit: asset.uri.commit, strategy: decodeStrategy(code, asset.name) });
  } catch {
    return Response.json({ error: "Could not open the sealed rules" }, { status: 500 });
  }
}
