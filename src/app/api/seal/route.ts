import { decodeStrategy } from "@/lib/strategy/codec";
import { seal } from "@/lib/strategy/sealed";

// POST /api/seal { code } -> { commit, sealed }
// Seals a strategy's rules before a private mint. Only the commitment and the sealed blob go on-chain.
export async function POST(req: Request) {
  let code = "";
  try {
    code = String((await req.json()).code ?? "");
    decodeStrategy(code); // validate before sealing
  } catch {
    return Response.json({ error: "bad strategy" }, { status: 400 });
  }
  try {
    return Response.json(seal(code));
  } catch {
    return Response.json({ error: "Private strategies are not configured on this server" }, { status: 500 });
  }
}
