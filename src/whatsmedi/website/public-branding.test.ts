import { describe, expect, it } from "vitest";
import en from "../../../messages/en.json";
import { MODE_STORAGE_KEY, STORAGE_KEY } from "@/lib/themes";
import { BRAND_HIERARCHY } from "@/whatsmedi/website/public-catalog";

function flatten(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(flatten);
  if (value && typeof value === "object") return Object.values(value).flatMap(flatten);
  return [];
}

describe("public WhatsMedi branding", () => {
  it("does not serialize legacy CRM or competitor marketing copy", () => {
    const copy = flatten(en).join(" ").toLowerCase();
    expect(copy).not.toContain("crm template for whatsapp");
    expect(copy).not.toContain("wacrm");
    expect(copy).not.toContain("openai or anthropic");
  });

  it("uses WhatsMedi-owned theme storage keys", () => {
    expect(STORAGE_KEY).toBe("whatsmedi.theme");
    expect(MODE_STORAGE_KEY).toBe("whatsmedi.mode");
  });

  it("keeps the parent, shared intelligence and four-product hierarchy canonical", () => {
    expect(BRAND_HIERARCHY.parent.name).toBe("WhatsMedi™");
    expect(BRAND_HIERARCHY.intelligence.name).toBe("MedCareGPT™");
    expect(BRAND_HIERARCHY.products.map((product) => product.name)).toEqual([
      "WhatsMedi Health™",
      "WhatsMedi Clinical Copilot™",
      "WhatsMedi One™",
      "WhatsMedi Healthcare AI Platform™",
    ]);
  });
});
