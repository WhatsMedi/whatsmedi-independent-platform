import type { AccountAuthorization } from '../operations/account-authorization';
import { isAccountAuthorization } from '../operations/account-authorization';
import type { PersonId } from '../identity/types';

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const CAREGIVER_PERMISSIONS = [
  'VIEW_HEALTH_RECORDS',
  'VIEW_REPORTS',
  'VIEW_REQUEST_STATUS',
  'MANAGE_APPOINTMENTS',
  'MANAGE_REMINDERS',
] as const;

export type CaregiverPermission = (typeof CAREGIVER_PERMISSIONS)[number];
export type CaregiverOperation = 'invite' | 'accept' | 'revoke';

export interface CaregiverCommandResult {
  grantId: string;
  personId: string;
  caregiverUserId: string;
  status: 'pending' | 'active' | 'revoked';
  permissions?: CaregiverPermission[];
  replayed: boolean;
}

export interface InviteCaregiverInput {
  personId: PersonId;
  commandKey: string;
  caregiverUserId: string;
  permissions: readonly CaregiverPermission[];
  expiresAt?: string | null;
}

export interface AcceptCaregiverInviteInput {
  personId: PersonId;
  commandKey: string;
  grantId: string;
}

export interface RevokeCaregiverGrantInput {
  personId: PersonId;
  commandKey: string;
  grantId: string;
  reason: string;
}

export interface CaregiverAuthorityRepository {
  apply(
    actor: AccountAuthorization,
    commandKey: string,
    operation: CaregiverOperation,
    payload: Record<string, unknown>
  ): Promise<CaregiverCommandResult>;
  assertScope(
    actor: AccountAuthorization,
    personId: PersonId,
    permission: CaregiverPermission
  ): Promise<void>;
}

export class CaregiverAuthorityError extends Error {
  constructor(
    message: string,
    readonly code: string
  ) {
    super(message);
  }
}

function fail(message: string): never {
  throw new CaregiverAuthorityError(message, '22023');
}

function requireAuthorization(value: AccountAuthorization) {
  if (!isAccountAuthorization(value))
    throw new CaregiverAuthorityError('Application authorization required', '42501');
  return value;
}

function requireUuid(value: unknown, label: string) {
  if (typeof value !== 'string' || !uuid.test(value)) fail(`Malformed ${label}`);
  return value;
}

function requireKey(value: unknown) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 200)
    fail('Malformed caregiver idempotency key');
  return value;
}

function requireText(value: unknown, label: string, maximum: number) {
  if (typeof value !== 'string' || !value.trim() || value.length > maximum)
    fail(`${label} required`);
  return value.trim();
}

function normalizePermissions(
  permissions: readonly CaregiverPermission[]
): CaregiverPermission[] {
  if (!Array.isArray(permissions) || permissions.length < 1 || permissions.length > 5)
    fail('At least one explicit caregiver permission is required');
  if (
    permissions.some(
      (permission) =>
        typeof permission !== 'string' ||
        !CAREGIVER_PERMISSIONS.includes(permission as CaregiverPermission)
    )
  )
    fail('Unsupported caregiver permission');
  const normalized = [...new Set(permissions)].sort() as CaregiverPermission[];
  if (normalized.length !== permissions.length)
    fail('Duplicate caregiver permission denied');
  return normalized;
}

function normalizeExpiry(value: string | null | undefined) {
  if (value == null) return null;
  if (typeof value !== 'string') fail('Malformed caregiver expiry');
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime()) || parsed.getTime() <= Date.now())
    fail('Future caregiver expiry required');
  return parsed.toISOString();
}

function requireOwner(actor: AccountAuthorization) {
  const trusted = requireAuthorization(actor);
  if (trusted.role !== 'owner')
    throw new CaregiverAuthorityError('Owner authority required', '42501');
  return trusted;
}

/**
 * Server-side caregiver lifecycle boundary. It never accepts caller-supplied
 * account or actor identifiers; the application passes a verified
 * AccountAuthorization and the database rechecks the authority.
 */
export class CaregiverAuthorityService {
  constructor(private readonly repository: CaregiverAuthorityRepository) {}

  async invite(owner: AccountAuthorization, input: InviteCaregiverInput) {
    const trusted = requireOwner(owner);
    const personId = requireUuid(input.personId, 'person identifier') as PersonId;
    const caregiverUserId = requireUuid(
      input.caregiverUserId,
      'caregiver identity'
    );
    if (caregiverUserId === trusted.userId)
      throw new CaregiverAuthorityError('Caregiver self-grant denied', '42501');
    return this.repository.apply(trusted, requireKey(input.commandKey), 'invite', {
      personId,
      caregiverUserId,
      permissions: normalizePermissions(input.permissions),
      expiresAt: normalizeExpiry(input.expiresAt),
    });
  }

  async accept(
    caregiver: AccountAuthorization,
    input: AcceptCaregiverInviteInput
  ) {
    const trusted = requireAuthorization(caregiver);
    return this.repository.apply(trusted, requireKey(input.commandKey), 'accept', {
      personId: requireUuid(input.personId, 'person identifier'),
      grantId: requireUuid(input.grantId, 'caregiver grant identifier'),
    });
  }

  async revoke(owner: AccountAuthorization, input: RevokeCaregiverGrantInput) {
    const trusted = requireOwner(owner);
    return this.repository.apply(trusted, requireKey(input.commandKey), 'revoke', {
      personId: requireUuid(input.personId, 'person identifier'),
      grantId: requireUuid(input.grantId, 'caregiver grant identifier'),
      reason: requireText(input.reason, 'Caregiver revocation reason', 1000),
    });
  }

  async assertScope(
    caregiver: AccountAuthorization,
    personId: PersonId,
    permission: CaregiverPermission
  ) {
    const trusted = requireAuthorization(caregiver);
    if (!CAREGIVER_PERMISSIONS.includes(permission))
      fail('Unsupported caregiver permission');
    return this.repository.assertScope(
      trusted,
      requireUuid(personId, 'person identifier') as PersonId,
      permission
    );
  }
}
