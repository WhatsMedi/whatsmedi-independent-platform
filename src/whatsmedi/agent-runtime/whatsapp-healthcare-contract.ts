import type { ProviderType } from '../provider-experience/provider-type-registry';
import {
  authorizeProviderWhatsAppRelease,
  type ProviderWhatsAppOperation,
  type ProviderWhatsAppReleaseControl,
} from '../provider-experience/whatsapp-release-controls';

/**
 * Closed vocabulary for conversational understanding. It is deliberately
 * broader than the currently executable command set: classification describes
 * what the person is trying to do, while the existing governed bridge remains
 * the only path that can perform a consequential action.
 */
export const SEEKER_WHATSAPP_INTENTS = [
  'ASK_HEALTH',
  'UNDERSTAND_REPORT',
  'FIND_PROVIDER',
  'FIND_PHARMACY',
  'FIND_CLINIC',
  'FIND_DOCTOR',
  'FIND_LAB',
  'BOOK_OR_REQUEST',
  'CHECK_STATUS',
  'FOLLOW_UP',
  'MANAGE_CONSENT',
  'SUPPORT',
] as const;

export const PROVIDER_WHATSAPP_INTENTS = [
  'ONBOARD',
  'VERIFY_STATUS',
  'MANAGE_SERVICES',
  'MANAGE_AVAILABILITY',
  'VIEW_REQUESTS',
  'ACCEPT_REQUEST',
  'REJECT_REQUEST',
  'UPDATE_REQUEST',
  'COMPLETE_REQUEST',
  'BILLING_STATUS',
  'SUBSCRIPTION_STATUS',
  'SUPPORT',
] as const;

export type SeekerWhatsAppIntent = (typeof SEEKER_WHATSAPP_INTENTS)[number];
export type ProviderWhatsAppIntent = (typeof PROVIDER_WHATSAPP_INTENTS)[number];
export type WhatsAppHealthcareIntent = SeekerWhatsAppIntent | ProviderWhatsAppIntent;

export const WHATSAPP_FALLBACK_SURFACES = [
  'WHATSAPP_NATIVE',
  'WHATSAPP_FLOW',
  'WHATSAPP_PAYMENT',
  'SECURE_WEB_REQUIRED',
  'HUMAN_REVIEW_REQUIRED',
  'NOT_ALLOWED',
] as const;
export type WhatsAppFallbackSurface = (typeof WHATSAPP_FALLBACK_SURFACES)[number];

/** Capabilities accepted by the existing durable-principal bridge. */
export const GOVERNED_WHATSAPP_CAPABILITIES = [
  'SEEKER_REQUEST_STATUS',
  'SEEKER_EPISODE_STATUS',
  'SEEKER_CANCEL_REQUEST',
  'SEEKER_FOLLOW_UP_DECISION',
  'SEEKER_REQUEST_SERVICE',
  'PROVIDER_VIEW_REQUESTS',
  'PROVIDER_ACCEPT_REQUEST',
  'PROVIDER_REJECT_REQUEST',
] as const;
export type GovernedWhatsAppCapability = (typeof GOVERNED_WHATSAPP_CAPABILITIES)[number];

export function isGovernedWhatsAppCapability(value: unknown): value is GovernedWhatsAppCapability {
  return typeof value === 'string' && (GOVERNED_WHATSAPP_CAPABILITIES as readonly string[]).includes(value);
}

/**
 * This is server-derived context, never a browser/message payload. It carries
 * no account, actor, request, provider, or patient identifier so text cannot
 * select another tenant or turn into an executable request by itself.
 */
export type ServerResolvedWhatsAppParticipant = Readonly<{
  role: 'SEEKER' | 'PROVIDER';
  identityVerified: boolean;
  revoked: boolean;
  consentActive: boolean;
  providerType?: ProviderType | null;
  geography?: string | null;
}>;

export type WhatsAppChannelAvailability = Readonly<{
  verified: boolean;
  flowAvailable: boolean;
  paymentAvailable: boolean;
}>;

export type WhatsAppHealthcareInteraction = Readonly<{
  intent: WhatsAppHealthcareIntent;
  surface: WhatsAppFallbackSurface;
  execution: 'INFORMATIONAL_ONLY' | 'GOVERNED_ACTION_REQUIRED' | 'NO_ACTION';
  capability: GovernedWhatsAppCapability | null;
  delivery: 'NO_SEND';
  reason: string;
}>;

export function classifyWhatsAppHealthcareIntent(
  role: ServerResolvedWhatsAppParticipant['role'],
  rawMessage: string,
): WhatsAppHealthcareIntent {
  const message = rawMessage.trim().toLowerCase();
  if (role === 'SEEKER') {
    if (/report|scan|x-ray|mri|lab result|रिपोर्ट/.test(message)) return 'UNDERSTAND_REPORT';
    if (/pharmacy|medicine|दवा|chemist/.test(message)) return 'FIND_PHARMACY';
    if (/clinic|क्लिनिक/.test(message)) return 'FIND_CLINIC';
    if (/doctor|डॉक्टर|physio|dental|dentist/.test(message)) return 'FIND_DOCTOR';
    if (/lab|diagnostic|test|लैब/.test(message)) return 'FIND_LAB';
    if (/provider|hospital|specialist/.test(message)) return 'FIND_PROVIDER';
    if (/book|appointment|request|बुकिंग|अपॉइंटमेंट/.test(message)) return 'BOOK_OR_REQUEST';
    if (/status|track|स्थिति/.test(message)) return 'CHECK_STATUS';
    if (/follow.?up|फॉलो/.test(message)) return 'FOLLOW_UP';
    if (/consent|privacy|सहमति/.test(message)) return 'MANAGE_CONSENT';
    if (/support|help|मदद/.test(message)) return 'SUPPORT';
    return 'ASK_HEALTH';
  }
  if (/accept|approve|स्वीकार/.test(message)) return 'ACCEPT_REQUEST';
  if (/reject|decline|अस्वीकार/.test(message)) return 'REJECT_REQUEST';
  if (/complete|completed|पूरा/.test(message)) return 'COMPLETE_REQUEST';
  if (/update|reschedule|status/.test(message)) return 'UPDATE_REQUEST';
  if (/request|inbox|booking|appointment/.test(message)) return 'VIEW_REQUESTS';
  if (/availability|available|hours|slot/.test(message)) return 'MANAGE_AVAILABILITY';
  if (/service|catalogue|catalog/.test(message)) return 'MANAGE_SERVICES';
  if (/verify|verification/.test(message)) return 'VERIFY_STATUS';
  if (/billing|invoice/.test(message)) return 'BILLING_STATUS';
  if (/subscription|plan/.test(message)) return 'SUBSCRIPTION_STATUS';
  if (/onboard|join|register|signup/.test(message)) return 'ONBOARD';
  return 'SUPPORT';
}

export function resolveWhatsAppHealthcareInteraction(input: Readonly<{
  participant: ServerResolvedWhatsAppParticipant;
  message: string;
  channel: WhatsAppChannelAvailability;
  releaseControls?: readonly ProviderWhatsAppReleaseControl[];
}>): WhatsAppHealthcareInteraction {
  const intent = classifyWhatsAppHealthcareIntent(input.participant.role, input.message);
  if (!input.participant.identityVerified || input.participant.revoked)
    return noAction(intent, 'NOT_ALLOWED', 'server_resolved_identity_required');
  if (!input.channel.verified)
    return noAction(intent, 'SECURE_WEB_REQUIRED', 'whatsapp_channel_unavailable');
  if (isEmergencyOrClinicalDecision(input.message))
    return noAction(intent, 'HUMAN_REVIEW_REQUIRED', 'emergency_or_clinical_decision_not_automated');

  if (input.participant.role === 'SEEKER') return resolveSeeker(intent as SeekerWhatsAppIntent, input);
  return resolveProvider(intent as ProviderWhatsAppIntent, input);
}

function resolveSeeker(
  intent: SeekerWhatsAppIntent,
  input: Readonly<{ participant: ServerResolvedWhatsAppParticipant; channel: WhatsAppChannelAvailability }>,
): WhatsAppHealthcareInteraction {
  switch (intent) {
    case 'ASK_HEALTH':
      return informational(intent, 'WHATSAPP_NATIVE', 'safe_information_only');
    case 'UNDERSTAND_REPORT':
      return noAction(intent, 'SECURE_WEB_REQUIRED', 'protected_report_handoff_required');
    case 'FIND_PROVIDER':
    case 'FIND_PHARMACY':
    case 'FIND_CLINIC':
    case 'FIND_DOCTOR':
    case 'FIND_LAB':
      return input.channel.flowAvailable
        ? informational(intent, 'WHATSAPP_FLOW', 'discovery_flow_only')
        : noAction(intent, 'SECURE_WEB_REQUIRED', 'discovery_flow_unavailable');
    case 'BOOK_OR_REQUEST':
      if (!input.participant.consentActive)
        return noAction(intent, 'NOT_ALLOWED', 'purpose_specific_consent_required');
      return governed(intent, 'SECURE_WEB_REQUIRED', 'SEEKER_REQUEST_SERVICE', 'authenticated_confirmation_required');
    case 'CHECK_STATUS':
      return governed(intent, 'WHATSAPP_NATIVE', 'SEEKER_REQUEST_STATUS', 'durable_principal_and_request_scope_required');
    case 'FOLLOW_UP':
      if (!input.participant.consentActive)
        return noAction(intent, 'NOT_ALLOWED', 'purpose_specific_consent_required');
      return governed(intent, 'SECURE_WEB_REQUIRED', 'SEEKER_FOLLOW_UP_DECISION', 'authorised_follow_up_required');
    case 'MANAGE_CONSENT':
      return input.channel.flowAvailable
        ? informational(intent, 'WHATSAPP_FLOW', 'consent_flow_requires_server_recording')
        : noAction(intent, 'SECURE_WEB_REQUIRED', 'consent_flow_unavailable');
    case 'SUPPORT':
      return informational(intent, 'WHATSAPP_NATIVE', 'support_only');
  }
}

function resolveProvider(
  intent: ProviderWhatsAppIntent,
  input: Readonly<{
    participant: ServerResolvedWhatsAppParticipant;
    channel: WhatsAppChannelAvailability;
    releaseControls?: readonly ProviderWhatsAppReleaseControl[];
  }>,
): WhatsAppHealthcareInteraction {
  if (intent === 'BILLING_STATUS' || intent === 'SUBSCRIPTION_STATUS' || intent === 'SUPPORT')
    return informational(intent, 'WHATSAPP_NATIVE', 'status_or_support_only');
  if (intent === 'MANAGE_SERVICES' || intent === 'MANAGE_AVAILABILITY' || intent === 'VERIFY_STATUS')
    return noAction(intent, 'SECURE_WEB_REQUIRED', 'protected_provider_workspace_required');
  if (intent === 'UPDATE_REQUEST' || intent === 'COMPLETE_REQUEST')
    return noAction(intent, 'HUMAN_REVIEW_REQUIRED', 'provider_update_not_enabled_for_chat');

  const operation = providerOperation(intent);
  const providerType = input.participant.providerType;
  const geography = input.participant.geography;
  if (!operation || !providerType || !geography)
    return noAction(intent, 'SECURE_WEB_REQUIRED', 'server_resolved_provider_release_context_required');
  const release = authorizeProviderWhatsAppRelease({
    providerType,
    geography,
    operation,
    whatsappChannelAvailable: input.channel.verified,
    controls: input.releaseControls ?? [],
  });
  if (!release.permitted) return noAction(intent, 'NOT_ALLOWED', release.reason);
  if (intent === 'ONBOARD') return informational(intent, 'WHATSAPP_FLOW', 'release_authorised_onboarding_flow');
  if (intent === 'VIEW_REQUESTS')
    return governed(intent, 'WHATSAPP_NATIVE', 'PROVIDER_VIEW_REQUESTS', 'durable_principal_and_provider_scope_required');
  if (intent === 'ACCEPT_REQUEST')
    return governed(intent, 'WHATSAPP_NATIVE', 'PROVIDER_ACCEPT_REQUEST', 'independent_provider_authority_required');
  return governed(intent, 'WHATSAPP_NATIVE', 'PROVIDER_REJECT_REQUEST', 'independent_provider_authority_required');
}

function providerOperation(intent: ProviderWhatsAppIntent): ProviderWhatsAppOperation | null {
  switch (intent) {
    case 'ONBOARD': return 'ONBOARD';
    case 'VIEW_REQUESTS': return 'VIEW_REQUESTS';
    case 'ACCEPT_REQUEST': return 'ACCEPT_REQUEST';
    case 'REJECT_REQUEST': return 'REJECT_REQUEST';
    default: return null;
  }
}

function isEmergencyOrClinicalDecision(message: string) {
  return /emergency|ambulance|chest pain|suicid|self.?harm|तुरंत|आपात/.test(message.toLowerCase());
}

function informational(
  intent: WhatsAppHealthcareIntent,
  surface: Extract<WhatsAppFallbackSurface, 'WHATSAPP_NATIVE' | 'WHATSAPP_FLOW'>,
  reason: string,
): WhatsAppHealthcareInteraction {
  return { intent, surface, execution: 'INFORMATIONAL_ONLY', capability: null, delivery: 'NO_SEND', reason };
}

function governed(
  intent: WhatsAppHealthcareIntent,
  surface: Extract<WhatsAppFallbackSurface, 'WHATSAPP_NATIVE' | 'SECURE_WEB_REQUIRED'>,
  capability: GovernedWhatsAppCapability,
  reason: string,
): WhatsAppHealthcareInteraction {
  return { intent, surface, execution: 'GOVERNED_ACTION_REQUIRED', capability, delivery: 'NO_SEND', reason };
}

function noAction(
  intent: WhatsAppHealthcareIntent,
  surface: Exclude<WhatsAppFallbackSurface, 'WHATSAPP_NATIVE' | 'WHATSAPP_FLOW' | 'WHATSAPP_PAYMENT'>,
  reason: string,
): WhatsAppHealthcareInteraction {
  return { intent, surface, execution: 'NO_ACTION', capability: null, delivery: 'NO_SEND', reason };
}
