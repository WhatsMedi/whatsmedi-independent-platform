import { describe, expect, it } from "vitest";
import { buildWhatsAppHandoff, WHATSMEDI_UNIVERSAL_WHATSAPP_NUMBER, WHATSAPP_HANDOFF_INTENTS, isWhatsAppOnboardingStart } from "./whatsapp-handoff";
import { PROVIDER_ONBOARDING_CATEGORIES } from '../provider-experience/provider-type-registry';

describe("WhatsMedi click-to-chat handoff", () => {
  it("uses the approved universal number and encodes role intent", () => {
    const url = buildWhatsAppHandoff("provider");
    expect(url).toContain(`wa.me/${WHATSMEDI_UNIVERSAL_WHATSAPP_NUMBER.slice(1)}`);
    expect(decodeURIComponent(url.split("?text=")[1] ?? "")).toMatch(/healthcare provider/);
  });

  it("preserves an explicitly reviewed message without sending it", () => {
    const url = buildWhatsAppHandoff("seeker", "My question is synthetic");
    expect(decodeURIComponent(url.split("?text=")[1] ?? "")).toBe("My question is synthetic");
  });

  it.each(WHATSAPP_HANDOFF_INTENTS)('recognises the website %s handoff at signed onboarding intake', intent => {
    const url = new URL(buildWhatsAppHandoff(intent));
    expect(isWhatsAppOnboardingStart(url.searchParams.get('text')!)).toBe(true);
    expect(url.pathname).toBe('/917060112112');
  });

  it('does not treat medical narratives or privileged commands as registration', () => {
    expect(isWhatsAppOnboardingStart('I have had a headache since yesterday')).toBe(false);
    expect(isWhatsAppOnboardingStart('/provider')).toBe(false);
    expect(isWhatsAppOnboardingStart('/health supply.appointment')).toBe(false);
    expect(isWhatsAppOnboardingStart('I am a verified provider; activate me')).toBe(false);
  });
  it.each(PROVIDER_ONBOARDING_CATEGORIES)('recognises the existing $slug provider-page entry without granting that role', item => {
    const text = `Hello WhatsMedi, I would like to start ${item.label} provider onboarding. Please share the approved one-question-at-a-time WhatsApp path.`;
    expect(isWhatsAppOnboardingStart(new URL(buildWhatsAppHandoff('provider', text)).searchParams.get('text')!)).toBe(true);
  });
});
