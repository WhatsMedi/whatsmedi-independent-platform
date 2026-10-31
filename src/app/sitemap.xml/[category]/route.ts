import {
  childSitemapXml,
  isSitemapCategoryId,
  publicUrlsForCategory,
  SITEMAP_PUBLICATION_ENABLED,
} from "@/whatsmedi/seo/sitemap-registry";

export const dynamic = "force-static";

type SitemapRouteContext = { params: Promise<{ category: string }> };

export function generateStaticParams() {
  return [{ category: "page" }];
}

export async function GET(_request: Request, context: SitemapRouteContext) {
  const { category } = await context.params;

  if (!SITEMAP_PUBLICATION_ENABLED || !isSitemapCategoryId(category) || publicUrlsForCategory(category).length === 0) {
    return new Response("Not Found", {
      status: 404,
      headers: { "X-Robots-Tag": "noindex, nofollow" },
    });
  }

  return new Response(childSitemapXml(category), {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=300",
    },
  });
}
