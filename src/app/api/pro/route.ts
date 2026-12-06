import { PublicKey } from "@solana/web3.js";
import { hasProPass } from "@/lib/solana/registry";
import { freeUsed, proCookie, proWallet, verifyProSignature } from "@/lib/market/gate";
import { FREE_SEARCHES_PER_DAY } from "@/lib/market/config";

// GET  /api/pro -> { pro, wallet, freeLeft }  this browser's access to Find best settings
// POST /api/pro { wallet, time, signature } -> start a Pro session if the wallet holds a paid Pro Pass
export async function GET(req: Request) {
  const wallet = proWallet(req);
  const pro = wallet ? await hasProPass(wallet).catch(() => false) : false;
  return Response.json({ pro, wallet: pro ? wallet : null, freeLeft: Math.max(0, FREE_SEARCHES_PER_DAY - freeUsed(req)) });
}

export async function POST(req: Request) {
  let wallet: string, time: number, signature: string;
  try {
    const b = await req.json();
    wallet = new PublicKey(String(b.wallet)).toBase58();
    time = Number(b.time);
    signature = String(b.signature);
  } catch {
    return Response.json({ error: "bad request" }, { status: 400 });
  }
  if (!verifyProSignature(wallet, time, signature)) return Response.json({ error: "Signature check failed, try again" }, { status: 403 });
  if (!(await hasProPass(wallet).catch(() => false)))
    return Response.json({ error: "No paid Pro Pass in this wallet yet. If you just minted it, wait a few seconds." }, { status: 402 });
  return Response.json({ pro: true, wallet }, { headers: { "set-cookie": proCookie(wallet) } });
}
