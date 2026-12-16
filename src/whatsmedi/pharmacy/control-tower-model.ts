import type { WorkspaceLoginResult } from './unified-workspace-login';

/** Read-only, offline control-tower projection. The eventual server must
 * independently authorize the account and collect fresh evidence from its
 * canonical stores. This module issues neither permissions nor release flags. */
export const CONTROL_TOWER_MODULES = [
  'registration', 'licence', 'pharmacist', 'compliance',
  'website', 'qr', 'stock', 'administration',
] as const;
type Module = typeof CONTROL_TOWER_MODULES[number];
type Evidence = Readonly<{
  accountId: string;
  module: Module;
  status: 'verified' | 'pending' | 'blocked';
  observedAt: number;
}>;
type Tile = Readonly<{
  module: Module;
  state: 'verified' | 'pending' | 'blocked' | 'unknown';
  reason: 'current_evidence' | 'missing_evidence' | 'stale_evidence' | 'conflicting_evidence' | 'invalid_evidence';
}>;
export type ControlTowerModel =
  | Readonly<{ state: 'unavailable' }>
  | Readonly<{ state: 'preview'; modules: readonly Tile[]; observed: number; verified: number; pending: number; blocked: number; unknown: number; releaseAuthorized: false }>;

const FRESHNESS_MS = 24 * 60 * 60 * 1000;

export function buildPharmacyControlTower(
  login: WorkspaceLoginResult,
  evidence: readonly Evidence[],
  now: number,
): ControlTowerModel {
  if (login.state !== 'selected' || !['admin', 'management'].includes(login.workspace.role) ||
      !Number.isSafeInteger(now) || now < 0 || !login.workspace.accountId)
    return { state: 'unavailable' };
  // Never merge observations from another account or accept unknown modules.
  if (evidence.length > 100 || evidence.some(e =>
    e.accountId !== login.workspace.accountId || !CONTROL_TOWER_MODULES.includes(e.module)))
    return { state: 'unavailable' };
  const modules: Tile[] = CONTROL_TOWER_MODULES.map(module => {
    const candidates = evidence.filter(e => e.module === module);
    if (!candidates.length) return { module, state: 'unknown', reason: 'missing_evidence' };
    if (candidates.length !== 1) return { module, state: 'unknown', reason: 'conflicting_evidence' };
    const item = candidates[0];
    if (!Number.isSafeInteger(item.observedAt) || item.observedAt < 0 || item.observedAt > now ||
        !['verified', 'pending', 'blocked'].includes(item.status))
      return { module, state: 'unknown', reason: 'invalid_evidence' };
    if (now - item.observedAt > FRESHNESS_MS)
      return { module, state: 'unknown', reason: 'stale_evidence' };
    return { module, state: item.status, reason: 'current_evidence' };
  });
  const count = (state: Tile['state']) => modules.filter(m => m.state === state).length;
  const unknown = count('unknown');
  return { state: 'preview', modules, observed: modules.length - unknown,
    verified: count('verified'), pending: count('pending'), blocked: count('blocked'),
    unknown, releaseAuthorized: false };
}
