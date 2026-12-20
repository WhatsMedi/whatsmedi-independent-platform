import { PHARMACY_MVP_ROLES, type PharmacyMvpRole } from './unified-mvp-catalogue';

/**
 * Offline workspace selection model. This never issues AccountAuthorization,
 * grants a role, creates membership or authorizes access to any record.
 * Production must load fresh memberships from a trusted server repository
 * and separately enforce the existing authorization, RLS and consent gates.
 */
type HumanRole = Exclude<PharmacyMvpRole, 'ai_agent'>;
export type WorkspaceMembership = Readonly<{
  id: string;
  userId: string;
  accountId: string;
  role: HumanRole;
  status: 'active' | 'pending' | 'revoked' | 'suspended';
  expiresAt: number | null;
}>;
export type WorkspaceSelection = Readonly<{
  membershipId: string;
  accountId: string;
  role: HumanRole;
}>;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function selectableWorkspaces(
  authenticatedUserId: string,
  memberships: readonly WorkspaceMembership[],
  now: number,
): readonly WorkspaceSelection[] {
  if (!uuid.test(authenticatedUserId) || !Number.isFinite(now)) return [];
  const counts = new Map<string, number>();
  for (const row of memberships) counts.set(row.id, (counts.get(row.id) ?? 0) + 1);
  const candidates = memberships.filter(row =>
    counts.get(row.id) === 1 &&
    uuid.test(row.id) && uuid.test(row.accountId) &&
    row.userId === authenticatedUserId &&
    row.status === 'active' &&
    PHARMACY_MVP_ROLES.includes(row.role) &&
    (row.role as string) !== 'ai_agent' &&
    (row.expiresAt === null || (Number.isFinite(row.expiresAt) && row.expiresAt > now))
  );
  // Conflicting duplicate account/role rows are excluded, not arbitrarily resolved.
  const scopeCounts = new Map<string, number>();
  for (const row of candidates) {
    const key = row.accountId + ':' + row.role;
    scopeCounts.set(key, (scopeCounts.get(key) ?? 0) + 1);
  }
  return candidates.filter(row => scopeCounts.get(row.accountId + ':' + row.role) === 1)
    .map(row => ({ membershipId: row.id, accountId: row.accountId, role: row.role }))
    .sort((a, b) => a.accountId.localeCompare(b.accountId) || a.role.localeCompare(b.role));
}

/** Selection is a navigation hint, never an authorization token. */
export function selectWorkspace(
  authenticatedUserId: string,
  memberships: readonly WorkspaceMembership[],
  requestedMembershipId: string,
  now: number,
): WorkspaceSelection | null {
  return selectableWorkspaces(authenticatedUserId, memberships, now)
    .find(row => row.membershipId === requestedMembershipId) ?? null;
}
