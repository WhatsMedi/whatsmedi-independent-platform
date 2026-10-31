import { SITEMAP_PUBLICATION_ENABLED, sitemapIndexXml } from "@/whatsmedi/seo/sitemap-registry";

export const dynamic = "force-static";

export function GET() {
  if (!SITEMAP_PUBLICATION_ENABLED) {
    return new Response("Not Found", {
      status: 404,
      headers: { "X-Robots-Tag": "noindex, nofollow" },
    });
  }

  return new Response(sitemapIndexXml(), {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=300",
    },
  });
}
