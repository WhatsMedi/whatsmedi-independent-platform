import { selectableWorkspaces, type WorkspaceMembership, type WorkspaceSelection } from './unified-workspace-selection';

/**
 * Offline login orchestration contract. Not a login endpoint, session issuer,
 * or authorization token. The injected port must eventually be implemented by
 * the trusted server, using verified session state and fresh memberships.
 * No WhatsApp sender, client claim, or cached selection proves identity.
 */
export type VerifiedWorkspaceSession = Readonly<{
  userId: string;
  assurance: 'aal1' | 'aal2';
  expiresAt: number;
}>;
export interface WorkspaceLoginPort {
  verifySession(): Promise<VerifiedWorkspaceSession | null>;
  loadMemberships(userId: string): Promise<readonly WorkspaceMembership[]>;
}
export type WorkspaceLoginResult =
  | Readonly<{ state: 'sign_in_required' | 'unavailable' | 'no_workspace' | 'selection_denied' }>
  | Readonly<{ state: 'choose_workspace'; choices: readonly WorkspaceSelection[] }>
  | Readonly<{ state: 'step_up_required' }>
  | Readonly<{ state: 'selected'; workspace: WorkspaceSelection }>;

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** All business/professional workspace selections require AAL2 in this MVP. */
export async function resolveWorkspaceLogin(
  port: WorkspaceLoginPort,
  requestedMembershipId: string | null,
  now: () => number = Date.now,
): Promise<WorkspaceLoginResult> {
  try {
    const session = await port.verifySession();
    const time = now();
    if (!session || !Number.isFinite(time) || !uuid.test(session.userId) ||
        !Number.isFinite(session.expiresAt) || session.expiresAt <= time ||
        !['aal1', 'aal2'].includes(session.assurance))
      return { state: 'sign_in_required' };
    const memberships = await port.loadMemberships(session.userId);
    const checkedAt = now();
    if (!Number.isFinite(checkedAt) || checkedAt < time || session.expiresAt <= checkedAt)
      return { state: 'sign_in_required' };
    const choices = selectableWorkspaces(session.userId, memberships, checkedAt);
    if (requestedMembershipId !== null && !uuid.test(requestedMembershipId))
      return { state: 'selection_denied' };
    if (!choices.length) return { state: 'no_workspace' };
    const chosen = requestedMembershipId === null
      ? (choices.length === 1 ? choices[0] : null)
      : choices.find(row => row.membershipId === requestedMembershipId) ?? null;
    if (!chosen) return requestedMembershipId === null
      ? { state: 'choose_workspace', choices }
      : { state: 'selection_denied' };
    if (chosen.role !== 'seeker' && session.assurance !== 'aal2')
      return { state: 'step_up_required' };
    return { state: 'selected', workspace: chosen };
  } catch {
    return { state: 'unavailable' };
  }
}
