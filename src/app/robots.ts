import type { MetadataRoute } from "next";
import { searchCrawlerDisallow } from "@/whatsmedi/seo/search-readiness";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        // Robots is crawl guidance only; server-side authorization remains the boundary.
        disallow: ["/api/", "/auth/", "/dashboard/", "/join/", "/whatsmedi-ai", "/early-access/", "/provider/", "/pharmacy/", "/build-control"],
      },
      // Search discovery is held until D1 publication approval. GPTBot remains
      // separate from search crawling and is never implicitly authorised.
      { userAgent: "OAI-SearchBot", disallow: searchCrawlerDisallow() },
      { userAgent: "GPTBot", disallow: "/" },
      { userAgent: "ChatGPT-User", allow: "/", disallow: ["/api/", "/auth/", "/dashboard/", "/join/", "/whatsmedi-ai", "/early-access/", "/provider/", "/pharmacy/", "/build-control"] },
    ],
  };
}
