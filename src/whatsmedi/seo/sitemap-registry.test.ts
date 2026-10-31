import { describe, expect, it } from "vitest";
import {
  CANONICAL_SITE_ORIGIN,
  SITEMAP_CATEGORIES,
  SITEMAP_CATEGORY_IDS,
  SITEMAP_PUBLICATION_ENABLED,
  childSitemapXml,
  escapeXml,
  includedCategories,
  isEligibleForPublicSitemap,
  passesSitemapEligibility,
  sitemapIndexXml,
} from "./sitemap-registry";

describe("WhatsMedi sitemap registry", () => {
  it("contains exactly 33 unique internal categories", () => {
    expect(SITEMAP_CATEGORY_IDS).toHaveLength(33);
    expect(new Set(SITEMAP_CATEGORY_IDS).size).toBe(33);
    expect(SITEMAP_CATEGORIES.map(({ id }) => id)).toEqual(SITEMAP_CATEGORY_IDS);
  });

  it("keeps publication disabled until D1 indexing approval", () => {
    expect(SITEMAP_PUBLICATION_ENABLED).toBe(false);
    expect(includedCategories()).toEqual([]);
    expect(sitemapIndexXml()).not.toContain("<sitemap><loc>");
    expect(childSitemapXml("page")).not.toContain("<url><loc>");
  });

  const approvedFixture = {
      routeExists: true,
      publicationApproved: true,
      accessibleWithoutAuthentication: true,
      canonicalUrlValid: true,
      indexable: true,
      notDraftOrFutureService: true,
      notSensitiveHealthcareInformation: true,
      reason: "test",
    } as const;

  it("requires every explicit eligibility condition before publication", () => {
    expect(passesSitemapEligibility(approvedFixture)).toBe(true);
    expect(passesSitemapEligibility({ ...approvedFixture, indexable: false })).toBe(false);
    expect(passesSitemapEligibility({ ...approvedFixture, routeExists: false })).toBe(false);
    expect(passesSitemapEligibility({ ...approvedFixture, notSensitiveHealthcareInformation: false })).toBe(false);
    expect(isEligibleForPublicSitemap(approvedFixture)).toBe(false);
  });

  it("keeps unpublished categories empty and emits valid XML structure", () => {
    expect(childSitemapXml("providers")).toContain("<urlset");
    expect(childSitemapXml("providers")).not.toContain("<url><loc>");
    expect(sitemapIndexXml()).toMatch(/^<\?xml version="1.0" encoding="UTF-8"\?>/);
    expect(CANONICAL_SITE_ORIGIN).toBe("https://whatsmedi.com");
    expect(escapeXml(`&<'\"`)).toBe("&amp;&lt;&apos;&quot;");
  });
});
