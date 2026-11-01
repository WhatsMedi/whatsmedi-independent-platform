import { describe, expect, it } from "vitest";
import {
  AI_PLATFORM_DEVELOPER_SECTIONS,
  MEDIMITRA_FOOTER_LINKS,
  PUBLIC_FOOTER_SECTION_ORDER,
} from "./public-catalog";

describe("canonical public footer structure", () => {
  it("keeps the approved nine-section DOM order with MediMitra after AI Platform", () => {
    expect(PUBLIC_FOOTER_SECTION_ORDER).toEqual([
      "Products",
      "For Seekers",
      "For Providers",
      "Healthcare Solutions",
      "AI Platform & Developers",
      "MediMitra™",
      "Resources & Learning",
      "Trust, Safety & Privacy",
      "Company",
    ]);
  });

  it("keeps six AI destinations and six footer-only MediMitra entries", () => {
    expect(AI_PLATFORM_DEVELOPER_SECTIONS.flatMap((section) => section.links).map((link) => link.href)).toEqual([
      "/products/healthcare-ai-platform",
      "/products/medcaregpt",
      "/explore/healthcare-ai",
      "/explore/ai-agents",
      "/explore/developers",
      "/explore/integrations",
    ]);
    expect(MEDIMITRA_FOOTER_LINKS).toHaveLength(6);
    expect(MEDIMITRA_FOOTER_LINKS.map((link) => link.label)).toEqual([
      "Explore MediMitra™",
      "Become a WAHealthPreneur™ · Early Access",
      "My MediMitra Network · Planned",
      "My Provider Network · Planned",
      "Earnings & Growth · Planned",
      "Partner Login / My WhatsMedi Space · Early Access",
    ]);
    expect(MEDIMITRA_FOOTER_LINKS[1].href).toBe("/medimitra");
  });
});
