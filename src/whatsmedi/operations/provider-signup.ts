import type { SupabaseClient } from '@supabase/supabase-js';
import { operate, OperationalError, type Operator } from './service';
import { isProviderType } from '@/whatsmedi/provider-experience/provider-type-registry';

/**
 * Entry channel is attribution on the canonical provision command.
 * It does not create a second provider, account, or clinic identity.
 */
export const PROVIDER_ENTRY_CHANNELS = [
  'whatsapp',
  'web',
  'qr',
  'medimitra',
] as const;

export type ProviderEntryChannel = (typeof PROVIDER_ENTRY_CHANNELS)[number];

export interface ProviderSignupInput {
  displayName: unknown;
  organisationName: unknown;
  clinicName: unknown;
  providerType: unknown;
  channel: unknown;
  referralReference?: unknown;
}

export interface ProviderSignupCommand {
  displayName: string;
  organisationName: string;
  clinicName: string;
  providerType: string;
  channel: ProviderEntryChannel;
  referralReference?: string;
}

function requiredText(value: unknown, message: string) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new OperationalError(message, '22023');
  }
  return value.trim();
}

export function isProviderEntryChannel(
  value: unknown
): value is ProviderEntryChannel {
  return (
    typeof value === 'string' &&
    (PROVIDER_ENTRY_CHANNELS as readonly string[]).includes(value)
  );
}

/** Canonical payload stored on whatsmedi_operational_commands. Account id is never taken from the caller. */
export function providerSignupCommand(
  input: ProviderSignupInput
): ProviderSignupCommand {
  if (!isProviderEntryChannel(input.channel)) {
    throw new OperationalError('Unknown provider entry channel', '22023');
  }
  const command: ProviderSignupCommand = {
    displayName: requiredText(input.displayName, 'Provider name required'),
    organisationName: requiredText(
      input.organisationName,
      'Organisation name required'
    ),
    clinicName: requiredText(input.clinicName, 'Clinic name required'),
    providerType: requiredText(input.providerType, 'Provider type required'),
    channel: input.channel,
  };
  if (!isProviderType(command.providerType)) {
    throw new OperationalError('Unsupported provider type', '22023');
  }
  if (input.referralReference != null && input.referralReference !== '') {
    command.referralReference = requiredText(
      input.referralReference,
      'Referral reference required'
    );
  }
  return command;
}

/**
 * Provider self-service activation.
 * Mobile verification is the auth.users phone confirmation boundary.
 * This function does not send OTP, SMS, or WhatsApp.
 * Unverified actors are rejected by the canonical provision command.
 */
export async function signupProvider(
  db: SupabaseClient,
  actor: Operator,
  key: string,
  input: ProviderSignupInput
) {
  return operate(db, actor, key, 'provision', {
    ...providerSignupCommand(input),
  });
}
