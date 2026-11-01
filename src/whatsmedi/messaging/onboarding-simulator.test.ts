import { describe, expect, it } from "vitest";
import { OnboardingSimulator, signSimulatorEvent } from "./onboarding-simulator";

describe("provider-independent onboarding simulator", () => {
  it("requires signatures and rejects replay while supporting delivery callbacks", () => {
    const simulator = new OnboardingSimulator();
    const secret = "development-only-simulator-secret";
    const body = JSON.stringify({ eventId: "evt-1", senderId: "sender-1", tenantId: "tenant-a", input: {} });
    expect(() => simulator.receive(body, null, secret)).toThrow(/signature/i);
    const first = simulator.receive(body, signSimulatorEvent(body, secret), secret);
    expect(first.duplicate).toBe(false);
    const replay = simulator.receive(body, signSimulatorEvent(body, secret), secret);
    expect(replay.duplicate).toBe(true);
    if (!first.outbox) throw new Error("Expected an outbound event");
    expect(simulator.callback(first.outbox.eventId, "delivered").status).toBe("delivered");
  });

  it("keeps sender identity and tenant context separate from role intent", () => {
    const simulator = new OnboardingSimulator();
    const secret = "secret";
    const body = JSON.stringify({ eventId: "evt-2", senderId: "sender-2", tenantId: "tenant-b", input: { role: "provider" } });
    const result = simulator.receive(body, signSimulatorEvent(body, secret), secret);
    expect(result.session?.sender.channelUserId).toBe("sender-2");
    expect(result.session?.tenantId).toBe("tenant-b");
    expect(result.session?.role).toBeUndefined();
  });
});
