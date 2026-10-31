/**
 * The public sitemap is intentionally conservative: a route must be both
 * published and explicitly approved for indexing before it can be emitted.
 * Route names, source files, and planned product areas are never evidence of
 * public availability.
 */
export const CANONICAL_SITE_ORIGIN = "https://whatsmedi.com";

/**
 * Release control: generation is complete, but sitemap publication must remain
 * off until the D1 public-indexing and production-source gates are approved.
 */
export const SITEMAP_PUBLICATION_ENABLED = false;

export const SITEMAP_CATEGORY_IDS = [
  "page", "product", "medcaregpt", "seekers", "providers", "provider-categories",
  "healthcare-ai", "ai-agents", "solutions", "health-conditions", "preventive-health",
  "family-health", "diagnostics", "pharmacy-network", "homecare", "care-navigation",
  "wholehealth", "enterprise", "payers", "developers", "integrations", "partners",
  "healthcare-guides", "provider-guides", "research", "stories", "news", "release",
  "faq", "safety", "privacy", "security", "company",
] as const;

export type SitemapCategoryId = (typeof SITEMAP_CATEGORY_IDS)[number];

export type SitemapCategory = Readonly<{
  id: SitemapCategoryId;
  /** The source that can approve a URL in this category. */
  contentSource: "website-route-registry" | "future-approved-content";
  /** A category is not public merely because it is registered. */
  publicationState: "published" | "unpublished";
  /** Repository-relative route paths that are eligible if published. */
  approvedRoutePatterns: readonly string[];
  inclusionReason: string;
}>;

export type SitemapEligibility = Readonly<{
  routeExists: boolean;
  publicationApproved: boolean;
  accessibleWithoutAuthentication: boolean;
  canonicalUrlValid: boolean;
  indexable: boolean;
  notDraftOrFutureService: boolean;
  notSensitiveHealthcareInformation: boolean;
  reason: string;
}>;

export type PublicSitemapUrl = Readonly<{
  pathname: "/";
  /** Only genuine source-revision evidence may set this field. */
  lastModified?: Date;
}>;

const publishedPage: SitemapCategory = {
  id: "page",
  contentSource: "website-route-registry",
  publicationState: "published",
  approvedRoutePatterns: ["/"],
  inclusionReason: "Approved public WhatsMedi homepage.",
};

const homepageEligibility: SitemapEligibility = {
  routeExists: true,
  publicationApproved: false,
  accessibleWithoutAuthentication: true,
  canonicalUrlValid: true,
  indexable: false,
  notDraftOrFutureService: true,
  notSensitiveHealthcareInformation: true,
  reason: "The public homepage is a future sitemap candidate, but D1 publication and global indexability are not approved.",
};

function unpublishedCategory(id: Exclude<SitemapCategoryId, "page">): SitemapCategory {
  return {
    id,
    contentSource: "future-approved-content",
    publicationState: "unpublished",
    approvedRoutePatterns: [],
    inclusionReason: "No approved, indexable public URL is currently published for this category.",
  };
}

export const SITEMAP_CATEGORIES: readonly SitemapCategory[] = [
  publishedPage,
  ...SITEMAP_CATEGORY_IDS.filter((id): id is Exclude<SitemapCategoryId, "page"> => id !== "page").map(unpublishedCategory),
];

export function passesSitemapEligibility(eligibility: SitemapEligibility): boolean {
  return eligibility.routeExists
    && eligibility.publicationApproved
    && eligibility.accessibleWithoutAuthentication
    && eligibility.canonicalUrlValid
    && eligibility.indexable
    && eligibility.notDraftOrFutureService
    && eligibility.notSensitiveHealthcareInformation;
}

export function isEligibleForPublicSitemap(eligibility: SitemapEligibility): boolean {
  return SITEMAP_PUBLICATION_ENABLED && passesSitemapEligibility(eligibility);
}

export function canonicalUrl(pathname: string): string {
  if (pathname !== "/") {
    throw new Error(`Only approved public sitemap paths may be canonicalized: ${pathname}`);
  }

  return `${CANONICAL_SITE_ORIGIN}/`;
}

export function publicUrlsForCategory(category: SitemapCategoryId): readonly PublicSitemapUrl[] {
  return category === "page" && isEligibleForPublicSitemap(homepageEligibility)
    ? [{ pathname: "/" }]
    : [];
}

export function includedCategories(): readonly SitemapCategory[] {
  return SITEMAP_CATEGORIES.filter((category) => publicUrlsForCategory(category.id).length > 0);
}

export function escapeXml(value: string): string {
  return value.replace(/[<>&'\"]/g, (character) => ({
    "<": "&lt;",
    ">": "&gt;",
    "&": "&amp;",
    "'": "&apos;",
    '"': "&quot;",
  })[character] ?? character);
}

export function sitemapIndexXml(): string {
  const entries = includedCategories()
    .map((category) => `  <sitemap><loc>${escapeXml(`${CANONICAL_SITE_ORIGIN}/sitemap.xml/${category.id}/`)}</loc></sitemap>`)
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</sitemapindex>\n`;
}

export function childSitemapXml(category: SitemapCategoryId): string {
  const entries = publicUrlsForCategory(category)
    .map((url) => `  <url><loc>${escapeXml(canonicalUrl(url.pathname))}</loc>${url.lastModified ? `<lastmod>${url.lastModified.toISOString()}</lastmod>` : ""}</url>`)
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`;
}

export function isSitemapCategoryId(value: string): value is SitemapCategoryId {
  return (SITEMAP_CATEGORY_IDS as readonly string[]).includes(value);
}
