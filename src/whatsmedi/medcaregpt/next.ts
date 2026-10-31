import { createHash } from 'node:crypto';
import type { HealthContext } from '../health-context/types';
import type { HealthOSState } from '../health-os/types';
import { deriveNextActions } from '../health-os/next-action';
import { HealthcareActionCatalog } from './action-catalog';
import type {
  ProductionAppointmentRequest,
  ProductionActionResult,
} from './gate-1-production-runtime';

const digest = (value: unknown) =>
  createHash('sha256').update(JSON.stringify(value)).digest('hex');

/** Provider updates are later proposals in the same Next capability, never new execution authority. */
export function reevaluateProviderNext(outcome: NextOutcome, state: HealthOSState) {
 const candidate=outcome.candidate,executionId=outcome.executionId;
 if(candidate.sourceContext.personId!==state.person.id) throw new Error('Next subject mismatch');
 const event=state.timeline.filter(e=>e.eventType==='provider_operational_state'&&e.metadata.gate==='5'&&e.metadata.executionId===executionId)
  .sort((a,b)=>Number(b.metadata.version)-Number(a.metadata.version))[0];
 if(!event||event.source!=='provider_entered'||event.accountId!==candidate.sourceContext.accountId||event.personId!==state.person.id||event.metadata.correlationId!==candidate.correlationId) throw new Error('Authoritative provider event required');
 const appointment=state.appointments.find(a=>a.id===executionId);
 if(appointment?.bookingState!==event.metadata.providerState) throw new Error('Provider state projection mismatch');
 const providerState=event.metadata.providerState;
 if(!['accepted','rejected','cancelled','failed','completed'].includes(String(providerState))) throw new Error('Unknown provider state');
 return {event,next:{id:digest([candidate.id,event.eventId,event.metadata.version]),previousCandidateId:candidate.id,executionId,eventId:event.eventId,
  decision:providerState==='accepted'?'prepare_for_appointment':providerState==='completed'?'review_provider_report':providerState==='rejected'?'seek_alternative_supply':providerState==='cancelled'?'review_cancelled_request':'human_review_failure',
  providerState,correlationId:candidate.correlationId,status:'proposed' as const,executionAuthorized:false,automaticExecution:false,fulfilmentIndependentlyVerified:false}};
}

/** Interpretation describes the request and its evidence; it grants no authority. */
export function interpretAppointmentContext(
  context: HealthContext,
  request: ProductionAppointmentRequest
) {
  if (
    context.accountId !== request.contact.accountId ||
    context.purpose !== 'appointment_booking'
  )
    throw new Error('Interpretation context boundary mismatch');
  return {
    context: {
      accountId: context.accountId,
      personId: context.personId,
      purpose: context.purpose,
      snapshot: digest(
        context.items
          .map((item) => ({ ...item }))
          .sort((a, b) => a.id.localeCompare(b.id))
      ),
    },
    meaning:
      'Explicit patient request for appointment coordination; no diagnosis or provider acceptance inferred.',
    need: request.appointmentType.trim(),
    evidence: context.items.map((item) => ({
      id: item.id,
      source: item.source,
      verificationStatus: item.verificationStatus,
    })),
  } as const;
}

export type NextCandidate = ReturnType<typeof evaluateAppointmentNext>;

/** Pure decision capability. No database, adapter, runtime or execution dependency. */
export function evaluateAppointmentNext(
  interpretation: ReturnType<typeof interpretAppointmentContext>,
  request: ProductionAppointmentRequest
) {
  const policy = new HealthcareActionCatalog().get('appointment.create')!;
  if (
    interpretation.context.accountId !== request.contact.accountId ||
    !interpretation.need ||
    request.actionId !== policy.actionId ||
    !Number.isFinite(Date.parse(request.scheduledAt)) ||
    !request.correlationId ||
    !request.idempotencyKey
  )
    throw new Error('Invalid Next input');
  const proposedAction = {
    actionId: policy.actionId,
    capability: policy.capability,
    input: {
      providerId: request.providerId,
      serviceId: request.serviceId,
      scheduledAt: new Date(request.scheduledAt).toISOString(),
      appointmentType: interpretation.need,
    },
  };
  return {
    id: digest([
      interpretation.context.accountId,
      interpretation.context.personId,
      request.idempotencyKey,
      proposedAction,
    ]),
    sourceContext: interpretation.context,
    interpretation,
    decision: 'request_appointment' as const,
    rationale:
      'Coordinate the explicit patient request through the existing appointment capability; provider confirmation remains pending.',
    priority: 'routine' as const,
    timing: proposedAction.input.scheduledAt,
    proposedAction,
    targetAgent: 'appointment' as const,
    requirements: {
      purpose: 'appointment_booking' as const,
      policy,
      currentIdentity: true,
      currentConsent: true,
      explicitConfirmation: true,
      eligibleProviderService: true,
    },
    status: 'proposed' as const,
    executionAuthorized: false as const,
    correlationId: request.correlationId,
    idempotencyKey: request.idempotencyKey,
  };
}

export interface NextOutcome {
  candidate: NextCandidate;
  executionId: string;
  status: ProductionActionResult['status'];
}

/** Uses the authoritative longitudinal projection. A recommendation never runs itself. */
export function reevaluateNext(
  outcome: NextOutcome,
  state: HealthOSState,
  now: string
) {
  const { candidate, executionId } = outcome;
  const event = state.timeline.find((event) => event.eventId === executionId);
  if (
    state.person.id !== candidate.sourceContext.personId ||
    !event ||
    event.accountId !== candidate.sourceContext.accountId ||
    event.personId !== state.person.id ||
    event.metadata.executionId !== executionId ||
    event.metadata.status !== outcome.status ||
    event.metadata.correlationId !== candidate.correlationId
  )
    throw new Error('Authoritative outcome evidence mismatch');
  const appointment = state.appointments.find((row) => row.id === executionId);
  const task = state.tasks.find((row) => row.id === executionId);
  const followUp = state.followUps.find((row) => row.id === executionId);
  if (
    outcome.status === 'completed' &&
    (!appointment ||
      appointment.bookingState !== 'pending' ||
      !task ||
      !followUp)
  )
    throw new Error('Successful coordination graph incomplete');
  if (outcome.status !== 'completed' && (appointment || task || followUp))
    throw new Error('Failed action has successful coordination rows');
  return {
    id: digest([candidate.id, executionId, event, now]),
    previousCandidateId: candidate.id,
    sourceOutcome: {
      executionId,
      eventId: event.eventId,
      status: outcome.status,
    },
    decision:
      outcome.status === 'completed'
        ? 'coordinate_pending_request'
        : 'human_review_failure',
    recommendations: deriveNextActions(state, now).filter(
      (action) => action.entityId === executionId
    ),
    priority: outcome.status === 'completed' ? 'routine' : 'review',
    status: 'proposed',
    executionAuthorized: false,
    automaticExecution: false,
    correlationId: candidate.correlationId,
    idempotencyKey: candidate.idempotencyKey,
    evaluatedAt: now,
  } as const;
}
