import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FoundingProviderOffer } from "./founding-provider-offer";
import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("canonical provider offer", () => {
  const source = readFileSync(resolve(process.cwd(), "src/whatsmedi/website/founding-provider-offer.tsx"), "utf8");

  it("uses truthful trial and founding-offer language", () => {
    vi.stubGlobal("React", React);
    expect(renderToStaticMarkup(<FoundingProviderOffer />)).toContain("15-Day Free Trial for Every Healthcare Provider");
    expect(source).toContain("Founding 1,000 Providers —");
    expect(source).toContain("Join as a Provider");
    expect(source).toContain("/signup?role=provider");
    expect(source).toContain("server-authorized activation");
    expect(source).toContain("restricted preview or Early Access");
    expect(source).toContain("no award or billing redemption is active");
  });
});
