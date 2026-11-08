import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PublicFooter } from "./public-footer";
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("unified public footer frame", () => {
  const source = readFileSync(resolve(process.cwd(), "src/whatsmedi/website/public-footer.tsx"), "utf8");

  it("keeps nine sections in the approved order and inside one footer root", () => {
    const labels = [
      "Products",
      "For Seekers",
      "For Providers",
      "Healthcare Solutions",
      "AI Platform & Developers",
      "MediMitra™",
      "Resources & Learning",
      "Trust, Safety & Privacy",
      "Company",
    ];
    const positions = labels.slice(0, 6).map((label) => source.indexOf(`[\"${label}\"`));
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(source).toContain('data-footer-frame="unified"');
    expect(source).toContain('data-footer-row="primary"');
    expect(source).toContain('data-footer-row="secondary"');
    expect(source).toContain('(["resources", "trust", "company"] as WebsiteFamily[])');
  });

  it("uses a continuous borderless section layout without inner card wrappers", () => {
    expect(source).toContain('className="border-t border-slate-200 bg-slate-50"');
    expect(source).not.toContain("rounded-2xl border border-slate");
    expect(source).not.toContain("shadow-");
  });

  it("keeps social destinations in one accessible footer row", () => {
    vi.stubGlobal("React", React);
    const html = renderToStaticMarkup(<PublicFooter />);
    expect(html).toContain('aria-label="WhatsMedi social media"');
    for (const platform of ["Instagram", "LinkedIn", "Facebook", "WhatsApp Support", "Share WhatsMedi on X"]) {
      expect(source).toContain(`label: "${platform}"`);
      expect(html).toContain(`aria-label="${platform} (opens in a new tab)"`);
    }
    expect(source).toContain("function SocialMark");
    expect(source).toContain('target="_blank"');
    expect(source).toContain('rel="noreferrer"');
  });
});
