import { describe, expect, it } from "vitest";
import {
  EARLY_ACCESS_EVENT_TAXONOMY,
  LIVE_ANALYTICS_ENABLED,
  OAI_SEARCH_CRAWLER_ENABLED,
  PROHIBITED_ANALYTICS_FIELDS,
  canRecordEarlyAccessSuccess,
  createPublicPlgEvent,
  createUniversalFunnelEvent,
  governedRequestMetrics,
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

  it("calculates only aggregate governed-request measures", () => {
    expect(governedRequestMetrics({ activatedProviders: 1, qualifiedRequests: 3, fulfilledRequests: 1, retainedSeekers: 1, successfulActions: 1, totalLatencyMs: 125, totalCostMinor: 40 })).toEqual({ activation: 1, qualifiedRequests: 3, fulfilment: 1, retention: 1, averageLatencyMs: 125, costPerSuccessfulActionMinor: 40 });
    expect(governedRequestMetrics({ activatedProviders: 0, qualifiedRequests: 0, fulfilledRequests: 0, retainedSeekers: 0, successfulActions: 0, totalLatencyMs: 0, totalCostMinor: 0 }).averageLatencyMs).toBeNull();
  });
  it('defines consent-minimised seeker and provider funnel events without an analytics sink', () => {
    expect(createUniversalFunnelEvent({ name: 'seeker_entry', audience: 'seeker', consented: false })).toBeNull();
    expect(createUniversalFunnelEvent({ name: 'provider_verified', audience: 'provider', consented: true, occurredAt: '2026-11-03T00:00:00.000Z' })).toEqual({ name: 'provider_verified', audience: 'provider', consented: true, occurredAt: '2026-11-03T00:00:00.000Z' });
  });
});
