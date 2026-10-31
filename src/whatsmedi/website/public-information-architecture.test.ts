import { describe, expect, it } from "vitest";
import { SITEMAP_CATEGORY_IDS } from "@/whatsmedi/seo/sitemap-registry";
import { PUBLIC_INFORMATION_ARCHITECTURE, PUBLIC_WEBSITE_SECTIONS } from "./public-information-architecture";

describe("public information architecture", () => {
  it("maps every sitemap category exactly once into the eight website sections", () => {
    expect(PUBLIC_WEBSITE_SECTIONS).toHaveLength(8);
    expect(PUBLIC_INFORMATION_ARCHITECTURE).toHaveLength(33);
    expect(PUBLIC_INFORMATION_ARCHITECTURE.map(({ category }) => category)).toEqual(SITEMAP_CATEGORY_IDS);
    expect(new Set(PUBLIC_INFORMATION_ARCHITECTURE.map(({ category }) => category)).size).toBe(33);
  });

  it("does not mark any future public page as published", () => {
    expect(PUBLIC_INFORMATION_ARCHITECTURE.every(({ publicationState }) => publicationState === "blocked")).toBe(true);
  });
});
