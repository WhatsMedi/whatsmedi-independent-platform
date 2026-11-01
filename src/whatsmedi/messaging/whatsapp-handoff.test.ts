import { describe, expect, it } from "vitest";
import { buildWhatsAppHandoff, WHATSMEDI_UNIVERSAL_WHATSAPP_NUMBER } from "./whatsapp-handoff";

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
});
