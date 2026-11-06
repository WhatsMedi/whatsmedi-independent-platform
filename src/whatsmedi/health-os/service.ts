import { validateCommand, validatePerson, validatePurpose } from './validation';
import {
  isAccountAuthorization,
  type AccountAuthorization,
} from '../operations/account-authorization';
import type { PersonId } from '../identity/types';
import type { HealthContextPurpose } from '../health-context/types';
import {
  deriveEligibleFollowUpCandidates,
  deriveNextActions,
} from './next-action';
import { orderTimeline } from './order';
import type { HealthOSRepository } from './repository';
import type { HealthOSCommand, HealthOSState } from './types';

export class HealthOSError extends Error {
  constructor(
    message: string,
    readonly code: string
  ) {
    super(message);
    this.name = 'HealthOSError';
  }
}

function requireActor(actor: AccountAuthorization) {
  if (!isAccountAuthorization(actor))
    throw new HealthOSError('Application authorization required', '42501');
  return actor;
}

export class HealthOSService {
  constructor(private readonly records: HealthOSRepository) {}

  async reconstruct(
    actor: AccountAuthorization,
    personId: PersonId,
    purpose: HealthContextPurpose,
    now = new Date().toISOString()
  ): Promise<HealthOSState> {
    const authorization = requireActor(actor);
    validatePerson(personId);
    validatePurpose(purpose);
    const snapshot = await this.records.read(authorization, personId, purpose);
    return this.assemble(snapshot, now);
  }

  async record(
    actor: AccountAuthorization,
    command: HealthOSCommand
  ): Promise<{ eventId: string; replayed: boolean; state: HealthOSState }> {
    const authorization = requireActor(actor);
    validateCommand(command);
    const result = await this.records.commit(authorization, command);
    const state = await this.reconstruct(
      authorization,
      command.personId,
      command.purpose
    );
    return { eventId: result.event.eventId, replayed: result.replayed, state };
  }

  private assemble(
    { boundary, body }: Awaited<ReturnType<HealthOSRepository['read']>>,
    now: string
  ): HealthOSState {
    const timeline = orderTimeline(body.timeline);
    const journeys = body.journeys;
    const partial = {
      followUps: body.followUps,
      appointments: body.appointments,
      reports: body.reports,
      tasks: body.tasks,
      journeys,
    };
    return {
      person: boundary.person!,
      familyCaregiver: boundary.consent
        .filter((consent) => consent.actorType === 'caregiver')
        .map((consent) => ({
          actorId: consent.actorId,
          relationship: consent.relationship,
          purpose: consent.purpose,
          status: consent.status,
        })),
      consent: boundary.consent,
      conditions: body.conditions,
      medications: body.medications,
      allergies: body.allergies,
      observations: body.observations,
      reports: body.reports,
      encounters: body.encounters,
      appointments: body.appointments,
      carePlans: journeys.filter((journey) => journey.state !== 'CLOSED'),
      journeys,
      tasks: body.tasks,
      followUps: body.followUps,
      outcomes: body.outcomes,
      timeline,
      audit: body.audit,
      nextActions: deriveNextActions(partial, now),
      engagementCandidates: deriveEligibleFollowUpCandidates(
        {
          person: boundary.person!,
          consent: boundary.consent,
          followUps: body.followUps,
        },
        now
      ),
    };
  }
}
