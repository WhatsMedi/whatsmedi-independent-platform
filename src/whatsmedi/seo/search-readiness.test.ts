import { describe, expect, it } from "vitest";
import {
  EARLY_ACCESS_EVENT_TAXONOMY,
  LIVE_ANALYTICS_ENABLED,
  OAI_SEARCH_CRAWLER_ENABLED,
  PROHIBITED_ANALYTICS_FIELDS,
  canRecordEarlyAccessSuccess,
  createPublicPlgEvent,
  searchCrawlerDisallow,
} from "./search-readiness";

describe("search readiness release controls", () => {
  it("keeps external crawling and analytics disabled", () => {
    expect(OAI_SEARCH_CRAWLER_ENABLED).toBe(false);
    expect(LIVE_ANALYTICS_ENABLED).toBe(false);
    expect(searchCrawlerDisallow()).toBe("/");
  });

  it("defines the approved event taxonomy without sensitive fields", () => {
    expect(EARLY_ACCESS_EVENT_TAXONOMY).toEqual([
      "early_access_view", "early_access_start", "early_access_submit_attempt",
      "early_access_submit_success", "early_access_submit_error",
    ]);
    expect(PROHIBITED_ANALYTICS_FIELDS).toContain("health_question");
    expect(canRecordEarlyAccessSuccess(true)).toBe(false);
  });

  it("requires explicit consent before creating a public PLG event", () => {
    expect(createPublicPlgEvent({ name: "whatsapp_handoff_click", surface: "whatsapp", consented: false })).toBeNull();
    expect(createPublicPlgEvent({ name: "first_value_activation", surface: "journey", consented: true, occurredAt: "2026-11-01T00:00:00.000Z" })).toEqual({
      name: "first_value_activation",
      surface: "journey",
      consented: true,
      occurredAt: "2026-11-01T00:00:00.000Z",
    });
  });
});
