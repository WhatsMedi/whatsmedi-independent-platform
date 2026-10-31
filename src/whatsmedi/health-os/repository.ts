import type { AccountAuthorization } from '../operations/account-authorization';
import type { HealthContextPurpose } from '../health-context/types';
import type { PersonId } from '../identity/types';
import type {
  HealthOSAppointment,
  HealthOSCommand,
  HealthOSConsent,
  HealthOSEvent,
  HealthOSFact,
  HealthOSFollowUp,
  HealthOSJourney,
  HealthOSOutcome,
  HealthOSTask,
} from './types';

export interface HealthOSBoundary {
  membership: 'active' | 'inactive' | null;
  person: { id: PersonId; displayName: string | null } | null;
  consent: HealthOSConsent[];
}

export interface HealthOSBody {
  conditions: HealthOSFact[];
  medications: HealthOSFact[];
  allergies: HealthOSFact[];
  observations: HealthOSFact[];
  reports: HealthOSFact[];
  encounters: HealthOSFact[];
  appointments: HealthOSAppointment[];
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
}

export interface HealthOSRepository {
  read(
    actor: AccountAuthorization,
    personId: PersonId,
    purpose: HealthContextPurpose
  ): Promise<{ boundary: HealthOSBoundary; body: HealthOSBody }>;
  commit(
    actor: AccountAuthorization,
    command: HealthOSCommand
  ): Promise<{ event: HealthOSEvent; replayed: boolean }>;
}
