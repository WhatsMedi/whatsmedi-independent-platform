import crypto from "node:crypto";
import { advanceOnboarding, createOnboardingSession, normalizeWhatsAppSender, type OnboardingInput, type OnboardingSession } from "./onboarding-state";

export type NormalizedInboundEvent = Readonly<{
  eventId: string;
  senderId: string;
  tenantId: string;
  input: Omit<OnboardingInput, "eventId">;
}>;

export type SimulatedDelivery = Readonly<{ eventId: string; status: "queued" | "sent" | "delivered" | "failed"; reason?: string }>;
export type OnboardingSimulatorSnapshot = Readonly<{
  sessions: readonly OnboardingSession[];
  seenEventIds: readonly string[];
  deliveries: readonly SimulatedDelivery[];
}>;

/** Development-only provider simulator. It requires signed events and never calls a messaging vendor. */
export function signSimulatorEvent(rawBody: string, secret: string) {
  return `sha256=${crypto.createHmac("sha256", secret).update(rawBody).digest("hex")}`;
}

export function verifySimulatorSignature(rawBody: string, signature: string | null, secret: string) {
  if (!signature?.startsWith("sha256=") || !secret) return false;
  const expected = signSimulatorEvent(rawBody, secret);
  const a = Buffer.from(signature); const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export class OnboardingSimulator {
  private readonly sessions = new Map<string, OnboardingSession>();
  private readonly seen = new Set<string>();
  private readonly deliveries = new Map<string, SimulatedDelivery>();

  constructor(snapshot?: OnboardingSimulatorSnapshot) {
    for (const session of snapshot?.sessions ?? []) this.sessions.set(session.sender.channelUserId, session);
    for (const eventId of snapshot?.seenEventIds ?? []) this.seen.add(eventId);
    for (const delivery of snapshot?.deliveries ?? []) this.deliveries.set(delivery.eventId, delivery);
  }

  receive(rawBody: string, signature: string | null, secret: string) {
    if (!verifySimulatorSignature(rawBody, signature, secret)) throw new Error("Invalid inbound signature");
    const event = JSON.parse(rawBody) as NormalizedInboundEvent;
    if (this.seen.has(event.eventId)) return { duplicate: true, session: this.sessions.get(event.senderId) ?? null };
    this.seen.add(event.eventId);
    const existing = this.sessions.get(event.senderId) ?? createOnboardingSession(event.tenantId, normalizeWhatsAppSender(event.senderId), `sim-${event.senderId}` as string);
    const result = advanceOnboarding(existing, { ...event.input, eventId: event.eventId });
    this.sessions.set(event.senderId, result.session);
    this.deliveries.set(result.outbox.eventId, result.outbox);
    return { duplicate: false, session: result.session, reply: result.reply, outbox: result.outbox };
  }

  callback(eventId: string, status: SimulatedDelivery["status"], reason?: string) {
    if (!this.deliveries.has(eventId)) throw new Error("Unknown outbound event");
    const next = { eventId, status, ...(reason ? { reason } : {}) };
    this.deliveries.set(eventId, next);
    return next;
  }

  session(senderId: string) { return this.sessions.get(senderId) ?? null; }

  snapshot(): OnboardingSimulatorSnapshot {
    return {
      sessions: [...this.sessions.values()],
      seenEventIds: [...this.seen],
      deliveries: [...this.deliveries.values()],
    };
  }
}
