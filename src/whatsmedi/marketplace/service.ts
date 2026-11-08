import type { SupabaseClient } from '@supabase/supabase-js';
import type { AccountAuthorization } from '../operations/account-authorization';
import { supplyRpc } from '../carenetwork/service';
import { evaluateProviderEligibility, assignmentEligibilityProvenance } from '../provider-experience/provider-eligibility-runtime';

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
  providerActive?: boolean;
  serviceActive?: boolean;
  capability?: string;
  supportedChannel?: string;
  serviceability?: unknown;
  availability?: unknown;
  sourceUpdatedAt?: string;
  eligibilityDecision?: string;
  eligibilityReason?: string;
  eligibilityEvaluatedAt?: string;
  eligibilityProvenance?: unknown;
}
export function matchSupply(
  db: SupabaseClient,
  actor: AccountAuthorization,
  personId: string,
  subjectActorId: string,
  input: {
    capability: string;
    location: string;
    deliveryMode: 'clinic' | 'remote';
    from: string;
    to: string;
    correlationId: string;
  }
) {
  if (!subjectActorId) {
    throw new Error('Marketplace subject actor is required');
  }
  return supplyRpc<MarketplaceMatch[]>(
    db,
    actor,
    'whatsmedi_marketplace_match',
    { p_person: personId, p_subject_actor: subjectActorId, p_input: input }
  ).then((matches) => matches.map((match) => {
    const channel = input.deliveryMode === 'remote' ? 'REMOTE' : input.deliveryMode === 'clinic' ? 'FACILITY' : 'DELIVERY';
    const verificationExpiresAt = Date.parse(match.verificationExpiresAt);
    const result = evaluateProviderEligibility({
      providerId: match.providerId,
      serviceId: match.serviceId,
      capability: match.capability ?? input.capability,
      channel,
      requestedLocation: { source: 'REQUEST', value: input.location },
      requestedTime: { source: 'REQUEST', startsAt: input.from, endsAt: input.to },
      serviceEnabled: match.serviceActive === true,
      providerActive: match.providerActive === true,
      availability: match.availability && (match.availability as { state?: string }).state === 'AVAILABLE' ? 'AVAILABLE' : 'UNKNOWN',
      serviceable: match.serviceability && (match.serviceability as { matched?: boolean }).matched === true ? 'SERVICEABLE' : 'UNKNOWN',
      freshness: Number.isFinite(verificationExpiresAt) && verificationExpiresAt > Date.now() ? 'CURRENT' : 'STALE',
      provenance: 'marketplace_rpc_persisted_candidate',
    });
    return {
      ...match,
      eligibilityDecision: result.decision.eligibility,
      eligibilityReason: result.reason,
      eligibilityEvaluatedAt: result.evaluatedAt,
      eligibilityProvenance: assignmentEligibilityProvenance(result),
    };
  }));
}
