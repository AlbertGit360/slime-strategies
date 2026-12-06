import { marketAuthority } from "@/lib/market/authority";

// GET /api/market/config -> the marketplace key (Transfer Delegate of listings and fee address).
export async function GET() {
  return Response.json({ authority: marketAuthority() });
}
