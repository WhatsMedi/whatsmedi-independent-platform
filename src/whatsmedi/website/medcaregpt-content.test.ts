import { describe, expect, it } from "vitest";
import { MEDCAREGPT_ATTRIBUTION, MEDCAREGPT_EXPERIENCES, MEDCAREGPT_HOMEPAGE_CAPABILITIES } from "./medcaregpt-content";

describe("MedCareGPT dedicated presentation", () => {
  it("covers the approved AI-first experience areas", () => {
    expect(MEDCAREGPT_EXPERIENCES.map((item) => item.title)).toEqual([
      "Conversational health AI",
      "Report understanding",
      "Healthcare knowledge",
      "Clinician assistance",
      "Governed AI agents",
      "Safety and governance",
    ]);
  });

  it("keeps WhatsMedi attribution and avoids competitor marketing copy", () => {
    expect(MEDCAREGPT_ATTRIBUTION).toBe("MedCareGPT™ — Healthcare AI by WhatsMedi™");
    expect(MEDCAREGPT_EXPERIENCES.map((item) => item.summary).join(" ")).not.toMatch(/OpenAI|Anthropic|WACRM/i);
  });

  it("keeps the homepage intelligence section to the approved four capabilities", () => {
    expect(MEDCAREGPT_HOMEPAGE_CAPABILITIES).toEqual([
      "Healthcare AI Conversations",
      "Medical Report Understanding",
      "Clinical AI Assistance",
      "Specialized Healthcare Agents",
    ]);
  });
});
