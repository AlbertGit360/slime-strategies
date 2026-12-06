import { slimeSvg } from "@/lib/slime-art";
import { TEMPLATES } from "@/lib/strategy/templates";
import type { TemplateId } from "@/lib/strategy/types";

export function generateStaticParams() {
  return [...TEMPLATES.flatMap((t) => [{ template: `${t.id}.svg` }, { template: `${t.id}-run.svg` }]), { template: "pass.svg" }];
}

// GET /api/img/<template>.svg or /api/img/<template>-run.svg — NFT image.
export async function GET(_req: Request, ctx: RouteContext<"/api/img/[template]">) {
  const { template } = await ctx.params;
  const m = template.match(/^([a-z]+)(-run)?\.svg$/);
  if (!m || !(m[1] === "pass" || TEMPLATES.some((t) => t.id === m[1]))) return new Response("not found", { status: 404 });
  return new Response(slimeSvg(m[1] as TemplateId | "pass", !!m[2]), {
    headers: { "content-type": "image/svg+xml", "cache-control": "public, max-age=3600", "access-control-allow-origin": "*" },
  });
}
