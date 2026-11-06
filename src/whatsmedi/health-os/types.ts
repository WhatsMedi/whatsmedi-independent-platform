import type { PersonId } from '../identity/types';
import type { HealthContextPurpose } from '../health-context/types';

/** Provenance values already stored by HealthOS. */
export type HealthOSSource =
  | 'self_reported'
  | 'provider_entered'
  | 'imported'
  | 'document_extracted'
  | 'system_recorded'
  | 'ai_suggested';

export type HealthOSDomain =
  | 'condition'
  | 'medication'
  | 'allergy'
  | 'observation'
  | 'document'
  | 'encounter';

export interface HealthOSFact {
  accountId: string;
  personId: PersonId;
  recordedBy: string | null;
  /** Canonical observation columns; null for other domains. Boolean values are unsupported. */
  valueNumeric: number | null;
  valueText: string | null;
  unit: string | null;
  code: string | null;
  codeSystem: string | null;
  domain: HealthOSDomain;
  id: string;
  displayText: string;
  status: string;
  source: HealthOSSource;
  sourceReference: string | null;
  verificationStatus: 'unverified' | 'verified' | 'rejected' | 'superseded';
  recordedAt: string;
  effectiveAt: string | null;
}

export interface HealthOSEvent {
  eventId: string;
  accountId: string;
  personId: PersonId;
  actorId: string;
  eventType: string;
  source: HealthOSSource;
  timestamp: string;
  correlationId: string | null;
  relatedEntity: { type: string; id: string } | null;
  metadata: Record<string, string | number | boolean | null>;
}

export interface HealthOSConsent {
  purpose: HealthContextPurpose;
  status: 'active' | 'revoked' | 'expired';
  actorType: string;
  actorId: string;
  relationship: string;
  expiresAt: string | null;
}

export interface HealthOSCaregiver {
  actorId: string;
  relationship: string;
  purpose: HealthContextPurpose;
  status: 'active' | 'revoked' | 'expired';
}

export interface HealthOSAppointment {
  journeyId?: string | null;
  id: string;
  status: string;
  scheduledAt: string | null;
  bookingState: string | null;
}

export interface HealthOSJourney {
  id: string;
  state: string;
}

export interface HealthOSTask {
  dueAt?: string | null;
  journeyId?: string | null;
  id: string;
  title: string;
  status: string;
}

export interface HealthOSFollowUp {
  journeyId?: string | null;
  id: string;
  status: string;
  scheduledAt: string | null;
}

export interface HealthOSOutcome {
  journeyId?: string | null;
  id: string;
  result: string;
}

/**
 * One reconstructable Health OS view.
 * Care plans are the existing care_request journeys. There is no second care-plan table.
 * Family context is the existing caregiver authorization, not a new relationship graph.
 */
export interface HealthOSState {
  person: { id: PersonId; displayName: string | null };
  familyCaregiver: HealthOSCaregiver[];
  consent: HealthOSConsent[];
  conditions: HealthOSFact[];
  medications: HealthOSFact[];
  allergies: HealthOSFact[];
  observations: HealthOSFact[];
  reports: HealthOSFact[];
  encounters: HealthOSFact[];
  appointments: HealthOSAppointment[];
  carePlans: HealthOSJourney[];
  journeys: HealthOSJourney[];
  tasks: HealthOSTask[];
  followUps: HealthOSFollowUp[];
  outcomes: HealthOSOutcome[];
  audit: {
    id: string;
    action: string;
    correlationId: string;
    createdAt: string;
  }[];
  timeline: HealthOSEvent[];
  nextActions: HealthOSNextAction[];
  /**
   * Consent-qualified health engagement candidates. They are not queued,
   * transported, or user-visible messages; a channel-specific boundary must
   * independently bind a recipient and delivery policy before any send.
   */
  engagementCandidates: HealthOSEngagementCandidate[];
}

export type HealthOSNextActionKind =
  | 'follow_up_due'
  | 'appointment_pending'
  | 'report_awaiting_review'
  | 'care_plan_task_due'
  | 'journey_step_pending';

export interface HealthOSNextAction {
  kind: HealthOSNextActionKind;
  entityId: string;
  reason: string;
}

export interface HealthOSEngagementCandidate {
  kind: 'follow_up_due';
  entityId: string;
  personId: PersonId;
  purpose: 'follow_up';
  scheduledAt: string;
  reason: string;
  delivery: 'candidate_only';
}

export interface HealthOSCreate {
  kind: 'create';
  domain: HealthOSDomain;
  displayText: string;
  status: string;
  effectiveAt?: string | null;
  valueText?: string | null;
  valueNumeric?: number | null;
  unit?: string | null;
  code?: string | null;
  codeSystem?: string | null;
}

export interface HealthOSUpdate {
  kind: 'update';
  domain: HealthOSDomain;
  entityId: string;
  status: string;
}

export interface HealthOSCommand {
  personId: PersonId;
  purpose: HealthContextPurpose;
  ingestKey: string;
  eventType: string;
  source: HealthOSSource;
  timestamp: string;
  correlationId?: string | null;
  change: HealthOSCreate | HealthOSUpdate;
}
