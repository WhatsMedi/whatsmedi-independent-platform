import {
  HealthContextAccessError,
  HealthContextService,
  type HealthContextAuthorizationChecker,
} from '../health-context/service';
import { HealthContextAccessPolicy } from '../health-context/access-policy';
import type { HealthContextRepository } from '../health-context/repository';
import type {
  HealthContext,
  HealthContextItem,
} from '../health-context/types';
import type { PersonId } from '../identity/types';
import {
  isAccountAuthorization,
  type AccountAuthorization,
} from '../operations/account-authorization';
import {
  CaregiverAuthorityService,
  type CaregiverPermission,
} from './caregiver-authority';
import type { MedicationReminderSnapshot } from './medication-reminders';

export interface CaregiverMedicationReminderReader {
  readForCaregiver(
    actor: AccountAuthorization,
    personId: PersonId
  ): Promise<MedicationReminderSnapshot>;
}

export class CaregiverReadError extends Error {
  constructor(message: string, readonly code = '42501') {
    super(message);
  }
}

function requireCaregiverAuthorization(value: AccountAuthorization) {
  if (!isAccountAuthorization(value))
    throw new CaregiverReadError('Application authorization required');
  return value;
}

/**
 * Narrow checker for one server-derived caregiver identity. It cannot be
 * constructed from client account, actor, or person fields, and it maps the
 * full health-record view only to the explicit VIEW_HEALTH_RECORDS scope.
 */
class CaregiverHealthRecordChecker
  implements HealthContextAuthorizationChecker
{
  constructor(
    private readonly caregiver: AccountAuthorization,
    private readonly authority: CaregiverAuthorityService
  ) {}

  async isAuthorized(request: Parameters<HealthContextAuthorizationChecker['isAuthorized']>[0]) {
    if (
      request.accountId !== this.caregiver.accountId ||
      request.actorType !== 'caregiver' ||
      request.actorId !== this.caregiver.userId ||
      request.purpose !== 'care_coordination'
    )
      return false;
    try {
      await this.authority.assertScope(
        this.caregiver,
        request.personId,
        'VIEW_HEALTH_RECORDS'
      );
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Server-only composition for durable caregiver grants. There is deliberately
 * no route here: an authenticated channel must derive AccountAuthorization
 * before calling this boundary.
 */
export class CaregiverReadService {
  constructor(
    private readonly authority: CaregiverAuthorityService,
    private readonly healthContextRepository: HealthContextRepository,
    private readonly reminderRepository: CaregiverMedicationReminderReader
  ) {}

  private async requireScope(
    caregiver: AccountAuthorization,
    personId: PersonId,
    permission: CaregiverPermission
  ) {
    const trusted = requireCaregiverAuthorization(caregiver);
    await this.authority.assertScope(trusted, personId, permission);
    return trusted;
  }

  async readHealthRecords(
    caregiver: AccountAuthorization,
    personId: PersonId
  ): Promise<HealthContext> {
    const trusted = requireCaregiverAuthorization(caregiver);
    const context = new HealthContextService(
      this.healthContextRepository,
      new HealthContextAccessPolicy(),
      new CaregiverHealthRecordChecker(trusted, this.authority)
    );
    return context.getContext({
      accountId: trusted.accountId,
      personId,
      purpose: 'care_coordination',
      actorType: 'caregiver',
      actorId: trusted.userId,
    });
  }

  /** VIEW_REPORTS exposes only document-domain evidence, never a full record. */
  async readReports(
    caregiver: AccountAuthorization,
    personId: PersonId
  ): Promise<HealthContext> {
    const trusted = await this.requireScope(caregiver, personId, 'VIEW_REPORTS');
    const membership = await this.healthContextRepository.getPersonAccountMembership(
      trusted.accountId,
      personId
    );
    if (membership !== 'active')
      throw new HealthContextAccessError('Person account membership is not active.');
    const items: HealthContextItem[] =
      await this.healthContextRepository.getHealthContextItems(
        trusted.accountId,
        personId,
        'care_coordination',
        'caregiver',
        ['document']
      );
    return {
      accountId: trusted.accountId,
      personId,
      generatedAt: new Date().toISOString(),
      purpose: 'care_coordination',
      activeActor: Object.freeze({ type: 'caregiver' as const, id: trusted.userId }),
      items,
    };
  }

  async readMedicationReminders(
    caregiver: AccountAuthorization,
    personId: PersonId
  ): Promise<MedicationReminderSnapshot> {
    const trusted = await this.requireScope(caregiver, personId, 'MANAGE_REMINDERS');
    return this.reminderRepository.readForCaregiver(trusted, personId);
  }
}
