import { describe, expect, it } from "vitest";
import { OnboardingSimulator, signSimulatorEvent } from "./onboarding-simulator";

describe("provider-independent onboarding simulator", () => {
  it('isolates the same sender and webhook ID across tenants', () => {
    const simulator = new OnboardingSimulator();
    for (const tenantId of ['tenant-a','tenant-b']) {
      const body=JSON.stringify({eventId:'same-id',senderId:'same-sender',tenantId,input:{}});
      expect(simulator.receive(body,signSimulatorEvent(body,'secret'),'secret').duplicate).toBe(false);
    }
    expect(simulator.session('same-sender','tenant-a')?.tenantId).toBe('tenant-a');
    expect(simulator.session('same-sender','tenant-b')?.tenantId).toBe('tenant-b');
    expect(()=>simulator.session('same-sender')).toThrow('Tenant context required');
  });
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

  it("rehydrates the onboarding session and delivery state after restart", () => {
    const secret = "restart-test-secret";
    const body = JSON.stringify({ eventId: "evt-restart", senderId: "sender-restart", tenantId: "tenant-restart", input: {} });
    const first = new OnboardingSimulator();
    const result = first.receive(body, signSimulatorEvent(body, secret), secret);
    const reopened = new OnboardingSimulator(first.snapshot());
    expect(reopened.session("sender-restart")?.id).toBe(result.session?.id);
    expect(reopened.receive(body, signSimulatorEvent(body, secret), secret).duplicate).toBe(true);
    expect(reopened.callback(result.outbox!.eventId, "delivered").status).toBe("delivered");
  });
});
