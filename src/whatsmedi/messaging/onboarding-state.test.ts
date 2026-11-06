import { describe, expect, it } from "vitest";
import { advanceOnboarding, createOnboardingSession, normalizeWhatsAppSender } from "./onboarding-state";

describe("WhatsApp-first onboarding contract", () => {
  it("walks a seeker one question at a time without granting access", () => {
    const sender = normalizeWhatsAppSender("business-user-001");
    let session = createOnboardingSession("synthetic-tenant", sender, "session-1");
    const steps = [
      { eventId: "e1" },
      { eventId: "e2" },
      { eventId: "e3", name: "Demo Seeker" },
      { eventId: "e4", language: "English" },
      { eventId: "e5", role: "seeker" as const },
      { eventId: "e6", consent: { necessary: true, messaging: true, noticeVersion: "whatsapp-onboarding-v1" } },
      { eventId: "e7", roleDetails: { intent: "health information" } },
      { eventId: "e8", text: "CONFIRM" },
    ];
    for (const input of steps) session = advanceOnboarding(session, input).session;
    expect(session.state).toBe("ONBOARDING_RECORDED");
    expect(session.role).toBe("seeker");
    expect(session.sender.dedupeKey).toBe("whatsapp:business-user-001");
  });

  it("rejects forged sender values, duplicate events and missing consent", () => {
    expect(() => normalizeWhatsAppSender("+91 70601 12112")).toThrow();
    const session = createOnboardingSession("tenant", normalizeWhatsAppSender("user-002"), "session-2");
    const first = advanceOnboarding(session, { eventId: "same" });
    expect(advanceOnboarding(first.session, { eventId: "same" }).reply).toMatch(/already processed/i);
    let current = first.session;
    current = advanceOnboarding(current, { eventId: "welcome" }).session;
    current = advanceOnboarding(current, { eventId: "name", name: "Demo" }).session;
    current = advanceOnboarding(current, { eventId: "language", language: "English" }).session;
    current = advanceOnboarding(current, { eventId: "role", role: "provider" }).session;
    expect(() => advanceOnboarding(current, { eventId: "consent", consent: { necessary: false, messaging: false, noticeVersion: "v1" } })).toThrow(/consent/i);
  });

  it("supports opt-out and keeps WaPilot delivery fail-closed", () => {
    const session = createOnboardingSession("tenant", normalizeWhatsAppSender("user-003"), "session-3");
    const result = advanceOnboarding(session, { eventId: "optout", command: "opt_out" });
    expect(result.session.state).toBe("OPTED_OUT");
    expect(result.outbox.status).toBe("queued");
    expect(result.outbox.template).toBe("opt_out_confirmed");
  });

  it("records category-neutral provider details and keeps review sender-driven state fail-closed", () => {
    let session = createOnboardingSession("tenant", normalizeWhatsAppSender("provider-001"), "provider-session");
    for (const input of [
      { eventId: "p1" },
      { eventId: "p2" },
      { eventId: "p3", name: "Synthetic Provider" },
      { eventId: "p4", language: "English" },
      { eventId: "p5", role: "provider" as const },
      { eventId: "p6", consent: { necessary: true, messaging: true, noticeVersion: "whatsapp-onboarding-v1" } },
    ]) session = advanceOnboarding(session, input).session;

    expect(() => advanceOnboarding(session, {
      eventId: "forbidden-document",
      providerDetails: {
        categorySlug: "pharmacies",
        organisationName: "Synthetic Pharmacy Organisation",
        workspaceName: "Synthetic Pharmacy Digital Space",
        drugLicenceDocument: "forbidden-in-chat",
      },
    })).toThrow(/secure authenticated handoff/i);

    session = advanceOnboarding(session, {
      eventId: "p7",
      providerDetails: {
        categorySlug: "pharmacies",
        organisationName: "Synthetic Pharmacy Organisation",
        workspaceName: "Synthetic Pharmacy Digital Space",
      },
    }).session;
    session = advanceOnboarding(session, { eventId: "p8", text: "CONFIRM" }).session;
    session = advanceOnboarding(session, { eventId: "p9" }).session;
    session = advanceOnboarding(session, { eventId: "p10" }).session;

    expect(session.state).toBe("VERIFY_PENDING");
    expect(session.providerDetails).toEqual({
      categorySlug: "pharmacies",
      providerType: "PHARMACY",
      organisationName: "Synthetic Pharmacy Organisation",
      workspaceName: "Synthetic Pharmacy Digital Space",
    });
    expect(JSON.stringify(session.providerDetails)).not.toMatch(/licen[cs]e|credential|document/i);
  });
});
