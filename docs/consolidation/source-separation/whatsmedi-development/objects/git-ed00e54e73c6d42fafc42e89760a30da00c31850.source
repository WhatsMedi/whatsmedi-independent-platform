import type { SupabaseClient } from '@supabase/supabase-js';
import type { AccountAuthorization } from '../operations/account-authorization';
import { supplyRpc } from '../carenetwork/service';

export interface MarketplaceMatch {
  matchId: string;
  providerId: string;
  serviceId: string;
  clinicId: string;
  location: string;
  deliveryMode: 'clinic' | 'remote';
  verificationReference: string;
  verificationExpiresAt: string;
  slotId: string;
  slotVersion: number;
  startsAt: string;
  endsAt: string;
  timezone: string;
  offeringId: string;
  offeringVersion: number;
  terms: string;
  priceMinor: number;
  currency: string;
  expiresAt: string;
  eligibility: 'appointment_request_only';
  clinicalEligibilityEstablished: false;
  serviceName: string;
}
export function matchSupply(
  db: SupabaseClient,
  actor: AccountAuthorization,
  personId: string,
  input: {
    capability: string;
    location: string;
    deliveryMode: 'clinic' | 'remote';
    from: string;
    to: string;
    correlationId: string;
  }
) {
  return supplyRpc<MarketplaceMatch[]>(
    db,
    actor,
    'whatsmedi_marketplace_match',
    { p_person: personId, p_input: input }
  );
}
