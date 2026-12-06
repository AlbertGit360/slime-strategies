// NFT metadata for the Pro Pass.
export async function GET(req: Request) {
  const origin = new URL(req.url).origin;
  return Response.json(
    {
      name: "Slime Strategies Pro Pass",
      symbol: "SLIMEPASS",
      description: "Unlocks the full Find best settings search on Slime Strategies: unlimited searches and all top results. Devnet.",
      image: `${origin}/api/img/pass.svg`,
      external_url: origin,
      attributes: [{ trait_type: "tier", value: "pro" }],
      properties: { files: [{ uri: `${origin}/api/img/pass.svg`, type: "image/svg+xml" }], category: "image" },
    },
    { headers: { "cache-control": "public, max-age=86400", "access-control-allow-origin": "*" } },
  );
}
