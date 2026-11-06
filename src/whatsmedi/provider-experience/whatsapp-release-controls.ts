import type { ProviderType } from './provider-type-registry';

/**
 * Provider capability readiness is deliberately distinct from commercial or
 * channel activation. These controls are server configuration: a WhatsApp
 * message never supplies its own category, geography, or release state.
 */
export const PROVIDER_WHATSAPP_OPERATIONS = [
  'ONBOARD',
  'VIEW_REQUESTS',
  'ACCEPT_REQUEST',
  'REJECT_REQUEST',
  'UPDATE_REQUEST',
  'COMPLETE_REQUEST',
] as const;

export type ProviderWhatsAppOperation = (typeof PROVIDER_WHATSAPP_OPERATIONS)[number];

export type ProviderWhatsAppReleaseControl = Readonly<{
  providerType: ProviderType;
  geography: string;
  /** Category contracts may be prepared without being commercially live. */
  prepared: boolean;
  categoryEnabled: boolean;
  onboardingEnabled: boolean;
  requestMatchingEnabled: boolean;
  transactionActionEnabled: boolean;
  whatsappWorkflowEnabled: boolean;
}>;

export type ProviderWhatsAppReleaseDecision =
  | Readonly<{ permitted: true; control: ProviderWhatsAppReleaseControl }>
  | Readonly<{
      permitted: false;
      reason:
        | 'release_not_configured'
        | 'category_not_prepared'
        | 'category_disabled'
        | 'onboarding_disabled'
        | 'request_matching_disabled'
        | 'transaction_action_disabled'
        | 'whatsapp_workflow_disabled'
        | 'whatsapp_channel_unavailable';
    }>;

export function authorizeProviderWhatsAppRelease(input: Readonly<{
  providerType: ProviderType;
  geography: string;
  operation: ProviderWhatsAppOperation;
  whatsappChannelAvailable: boolean;
  controls: readonly ProviderWhatsAppReleaseControl[];
}>): ProviderWhatsAppReleaseDecision {
  const control = input.controls.find(
    (candidate) =>
      candidate.providerType === input.providerType &&
      candidate.geography === input.geography,
  );
  if (!control) return { permitted: false, reason: 'release_not_configured' };
  if (!control.prepared) return { permitted: false, reason: 'category_not_prepared' };
  if (!control.categoryEnabled) return { permitted: false, reason: 'category_disabled' };
  if (!input.whatsappChannelAvailable)
    return { permitted: false, reason: 'whatsapp_channel_unavailable' };
  if (!control.whatsappWorkflowEnabled)
    return { permitted: false, reason: 'whatsapp_workflow_disabled' };
  if (input.operation === 'ONBOARD' && !control.onboardingEnabled)
    return { permitted: false, reason: 'onboarding_disabled' };
  if (input.operation === 'VIEW_REQUESTS' && !control.requestMatchingEnabled)
    return { permitted: false, reason: 'request_matching_disabled' };
  if (
    input.operation !== 'ONBOARD' &&
    input.operation !== 'VIEW_REQUESTS' &&
    !control.transactionActionEnabled
  )
    return { permitted: false, reason: 'transaction_action_disabled' };
  return { permitted: true, control };
}
