import crypto from "node:crypto";
import {
  PROVIDER_ONBOARDING_CATEGORIES,
  type ProviderType,
} from "@/whatsmedi/provider-experience/provider-type-registry";

export const ONBOARDING_STATES = [
  "FIRST_CONTACT", "WELCOME", "NAME", "LANGUAGE", "ROLE", "CONSENT",
  "ROLE_DETAILS", "REVIEW", "ONBOARDING_RECORDED", "VERIFY_PENDING", "ELIGIBLE",
  "DECLINED", "OPTED_OUT",
] as const;
export type OnboardingState = (typeof ONBOARDING_STATES)[number];
export type StakeholderRole = "seeker" | "provider" | "medimitra" | "developer";

export type NormalizedWhatsAppSender = Readonly<{
  channel: "whatsapp";
  channelUserId: string;
  dedupeKey: string;
}>;

export type OnboardingSession = Readonly<{
  id: string;
  tenantId: string;
  sender: NormalizedWhatsAppSender;
  state: OnboardingState;
  role?: StakeholderRole;
  name?: string;
  language?: string;
  consent?: { necessary: boolean; messaging: boolean; noticeVersion: string };
  roleDetails?: Record<string, string>;
  providerDetails?: ProviderOnboardingDetails;
  providerDraft?: Partial<Pick<ProviderOnboardingDetails, 'categorySlug' | 'organisationName' | 'workspaceName'>>;
  editReturnState?: OnboardingState;
  eventIds: readonly string[];
  updatedAt: string;
}>;

export type OnboardingInput = Readonly<{
  eventId: string;
  text?: string;
  name?: string;
  language?: string;
  role?: StakeholderRole;
  consent?: { necessary: boolean; messaging: boolean; noticeVersion: string };
  roleDetails?: Record<string, string>;
  providerDetails?: ProviderOnboardingDetailsInput;
  command?: "interrupt" | "resume" | "correct" | "decline" | "opt_out";
}>;

/**
 * Non-sensitive provider intent captured during the short WhatsApp intake.
 * Credential evidence is deliberately not part of this contract: it belongs
 * in the existing authenticated, private document handoff.
 */
export type ProviderOnboardingDetails = Readonly<{
  categorySlug: string;
  providerType: ProviderType | null;
  organisationName: string;
  workspaceName: string;
}>;

export type ProviderOnboardingDetailsInput = Readonly<{
  categorySlug?: unknown;
  organisationName?: unknown;
  workspaceName?: unknown;
  [key: string]: unknown;
}>;

export type OnboardingResult = Readonly<{
  session: OnboardingSession;
  reply: string;
  outbox: Readonly<{ eventId: string; status: "queued"; template: string }>;
}>;

/** Normalize only a trusted inbound channel identifier; a user-entered phone number is never accepted here. */
export function normalizeWhatsAppSender(channelUserId: string): NormalizedWhatsAppSender {
  const value = channelUserId.trim();
  if (!/^[A-Za-z0-9._:-]{3,160}$/.test(value)) throw new Error("Invalid WhatsApp sender identity");
  return { channel: "whatsapp", channelUserId: value, dedupeKey: `whatsapp:${value}` };
}

const nextState: Partial<Record<OnboardingState, OnboardingState>> = {
  FIRST_CONTACT: "WELCOME", WELCOME: "NAME", NAME: "LANGUAGE", LANGUAGE: "ROLE",
  ROLE: "CONSENT", CONSENT: "ROLE_DETAILS", ROLE_DETAILS: "REVIEW", REVIEW: "ONBOARDING_RECORDED",
  ONBOARDING_RECORDED: "VERIFY_PENDING",
};

function boundedText(value: unknown, field: string) {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${field} is required`);
  return value.trim().slice(0, 160);
}

function providerDetails(input: ProviderOnboardingDetailsInput | undefined): ProviderOnboardingDetails {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Provider category and organisation details are required");
  }
  if (Object.keys(input).some((key) => /credential|licen[cs]e|document|upload|file/i.test(key))) {
    throw new Error("Credential documents must be submitted through the secure authenticated handoff");
  }
  const categorySlug = boundedText(input.categorySlug, "Provider category");
  const category = PROVIDER_ONBOARDING_CATEGORIES.find((candidate) => candidate.slug === categorySlug);
  if (!category) throw new Error("Choose a supported provider category");
  return {
    categorySlug: category.slug,
    providerType: category.providerType,
    organisationName: boundedText(input.organisationName, "Organisation name"),
    workspaceName: boundedText(input.workspaceName, "Digital Space name"),
  };
}

function outbox(session: OnboardingSession, template: string) {
  return { eventId: crypto.createHash("sha256").update(`${session.tenantId}:${session.id}:${session.eventIds.at(-1) ?? ''}:${template}`).digest("hex"), status: "queued" as const, template };
}

function templateFor(role?: StakeholderRole) {
  return role ? `welcome_${role}` : "welcome_general";
}

/** Pure, replay-safe state transition. Persistence is injected by the caller; no live vendor calls occur here. */
export function advanceOnboarding(session: OnboardingSession, input: OnboardingInput): OnboardingResult {
  if (session.eventIds.includes(input.eventId)) return { session, reply: "This message was already processed.", outbox: outbox(session, "duplicate") };
  if (input.command === "opt_out") {
    const next = { ...session, state: "OPTED_OUT" as const, eventIds: [...session.eventIds, input.eventId], updatedAt: new Date().toISOString() };
    return { session: next, reply: "You are opted out of WhatsMedi WhatsApp onboarding messages. Reply START if you later decide to restart onboarding.", outbox: outbox(next, "opt_out_confirmed") };
  }
  if (input.command === "decline") {
    const next = { ...session, state: "DECLINED" as const, eventIds: [...session.eventIds, input.eventId], updatedAt: new Date().toISOString() };
    return { session: next, reply: "No problem. Nothing has been activated and no privileged access was granted.", outbox: outbox(next, "consent_declined") };
  }
  if (session.state === "OPTED_OUT" || session.state === "DECLINED") throw new Error("Onboarding must be explicitly restarted");
  if (input.command === "interrupt" || input.command === "resume") return { session, reply: "Your WhatsMedi onboarding state is saved. We can continue with the next question when you are ready.", outbox: outbox(session, "resume") };

  const state = session.state;
  const patch: {
    name?: string;
    language?: string;
    role?: StakeholderRole;
    consent?: OnboardingSession["consent"];
    roleDetails?: Record<string, string>;
    providerDetails?: ProviderOnboardingDetails;
  } = {};
  let reply = "";
  if (state === "FIRST_CONTACT") reply = "Welcome to WhatsMedi. I will ask a few short questions, one at a time.";
  else if (state === "WELCOME") reply = "What name should we use for your WhatsMedi profile?";
  else if (state === "NAME") { if (!input.name?.trim()) throw new Error("A name is required"); patch.name = input.name.trim().slice(0, 120); reply = "Which language would you prefer for this conversation?"; }
  else if (state === "LANGUAGE") { if (!input.language?.trim()) throw new Error("A language is required"); patch.language = input.language.trim().slice(0, 40); reply = "Which WhatsMedi path fits you: seeker, provider, MediMitra or developer?"; }
  else if (state === "ROLE") { if (!input.role || !['seeker', 'provider', 'medimitra', 'developer'].includes(input.role)) throw new Error("Choose a supported stakeholder path"); patch.role = input.role; reply = "Do you consent to necessary onboarding processing and WhatsApp replies?"; }
  else if (state === "CONSENT") { if (!input.consent?.necessary || !input.consent.noticeVersion) throw new Error("Necessary consent is required"); patch.consent = input.consent; reply = "Tell us the minimum role details needed for your selected path."; }
  else if (state === "ROLE_DETAILS") {
    if (session.role === "provider") {
      patch.providerDetails = providerDetails(input.providerDetails);
      reply = patch.providerDetails.providerType
        ? "Please review your provider category and Digital Space details. Reply CONFIRM to record your onboarding interest. Credentials are submitted only after secure sign-in."
        : "This category is currently Early Access. Please review your details and reply CONFIRM to record interest; no workspace or services will be activated.";
    } else {
      if (!input.roleDetails || Object.keys(input.roleDetails).length === 0) throw new Error("Role details are required");
      patch.roleDetails = input.roleDetails;
      reply = "Please review your details. Reply CONFIRM to record onboarding interest.";
    }
  }
  else if (state === "REVIEW") { if (input.text?.trim().toLowerCase() !== "confirm") throw new Error("Reply CONFIRM to record onboarding interest"); reply = session.role === 'provider' ? "Your provider onboarding details are recorded. Secure identity linking, private credential handoff and independent review are required before any provider workspace capability is authorized." : "Your onboarding preferences are recorded. Secure identity linking and purpose-specific consent are required before accessing personal records or carrying out healthcare actions."; }
  else if (state === "ONBOARDING_RECORDED") { reply = "Your identity and role are pending independent verification."; }
  // This is intentionally terminal for sender-driven messages. Only the
  // server-side provider authorization path can make workspace capabilities
  // available after authenticated identity, private evidence and independent
  // review have all succeeded.
  else if (state === "VERIFY_PENDING") { reply = "Independent verification is pending. No provider workspace capability has been authorized."; }
  else if (state === "ELIGIBLE") { reply = "Your approved WhatsMedi workspace is ready when the verified membership is active."; }
  const next = { ...session, ...patch, state: nextState[state] ?? state, eventIds: [...session.eventIds, input.eventId], updatedAt: new Date().toISOString() };
  return { session: next, reply, outbox: outbox(next, templateFor(next.role)) };
}

export function createOnboardingSession(tenantId: string, sender: NormalizedWhatsAppSender, id: string = crypto.randomUUID()): OnboardingSession {
  if (!tenantId.trim()) throw new Error("Tenant is required");
  return { id, tenantId, sender, state: "FIRST_CONTACT", eventIds: [], updatedAt: new Date().toISOString() };
}
