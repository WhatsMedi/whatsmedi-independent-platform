export type ProviderInboxSource =
  | 'PHARMACY'
  | 'APPOINTMENT'
  | 'DIAGNOSTICS'
  | 'REFERRAL'
  | 'FOLLOW_UP'
  | 'CLARIFICATION'
  | 'FULFILMENT';
export type ProviderInboxState =
  | 'NEW'
  | 'REVIEW_REQUIRED'
  | 'WAITING_FOR_PROVIDER'
  | 'WAITING_FOR_SEEKER'
  | 'IN_PROGRESS'
  | 'READY_FOR_FULFILMENT'
  | 'FOLLOW_UP_DUE'
  | 'COMPLETED'
  | 'RECOVERY_NEEDED';
export type ProviderInboxActionBy = 'PROVIDER' | 'SEEKER' | 'SYSTEM' | 'NO_ACTION';
export type ProviderInboxSourceStatus = Readonly<{
  source: ProviderInboxSource;
  status: 'AVAILABLE' | 'UNAVAILABLE';
  error?: string;
}>;
export type ProviderInboxRead = Readonly<{
  items: ProviderInboxItem[];
  sources: ProviderInboxSourceStatus[];
  partial: boolean;
}>;
export type ProviderInboxCounts = Readonly<
  Record<
    | 'totalActionable'
    | 'waitingOnProvider'
    | 'waitingOnSeeker'
    | 'inProgress'
    | 'followUpDue'
    | 'recoveryNeeded',
    number
  >
>;

export type ProviderInboxItem = Readonly<{
  itemId: string;
  sourceType: ProviderInboxSource;
  sourceId: string;
  providerId: string;
  organisationId?: string | null;
  serviceId?: string | null;
  capability?: string | null;
  recipientPersonId?: string | null;
  sourceState: string;
  state: ProviderInboxState;
  priority: number;
  actionRequiredBy: ProviderInboxActionBy;
  nextAction?: string | null;
  createdAt: string;
  updatedAt: string;
  dueAt?: string | null;
  provenance: string;
}>;

export type ProviderInboxSourceRow = Omit<
  ProviderInboxItem,
  'itemId' | 'state' | 'priority' | 'actionRequiredBy'
> & {
  state: string;
  itemId?: string;
  priority?: number;
  actionRequiredBy?: ProviderInboxActionBy;
  nextAction?: string | null;
};

const normalize = (row: ProviderInboxSourceRow): ProviderInboxState => {
  const value = row.state.toUpperCase();
  if (['COMPLETED', 'DELIVERED', 'CLOSED'].includes(value)) return 'COMPLETED';
  if (['FAILED', 'EXCEPTION', 'CANCELLED', 'RECOVERY_NEEDED'].includes(value))
    return 'RECOVERY_NEEDED';
  if (['READY', 'READY_FOR_DISPATCH', 'PACKED'].includes(value)) return 'READY_FOR_FULFILMENT';
  if (['FOLLOW_UP_DUE', 'DUE'].includes(value)) return 'FOLLOW_UP_DUE';
  if (['WAITING_FOR_SEEKER', 'CLARIFICATION_REQUIRED'].includes(value)) return 'WAITING_FOR_SEEKER';
  if (['NEW', 'RECEIVED', 'PENDING'].includes(value)) return 'NEW';
  if (['REVIEW', 'REVIEW_REQUIRED', 'PRESCRIPTION_REVIEW'].includes(value))
    return 'REVIEW_REQUIRED';
  if (['IN_PROGRESS', 'PICKING', 'SCHEDULED', 'CONFIRMED'].includes(value)) return 'IN_PROGRESS';
  return 'WAITING_FOR_PROVIDER';
};

export function projectProviderInbox(rows: readonly ProviderInboxSourceRow[]): ProviderInboxItem[] {
  const projected = rows.map((row) => ({
    ...row,
    itemId: row.itemId ?? `${row.sourceType}:${row.sourceId}`,
    state: normalize(row),
    priority: row.priority ?? (row.actionRequiredBy === 'PROVIDER' ? 50 : 10),
    actionRequiredBy: row.actionRequiredBy ?? 'NO_ACTION',
  }));
  const deduped = new Map<string, ProviderInboxItem>();
  for (const item of projected) {
    const prior = deduped.get(item.itemId);
    if (!prior || item.priority > prior.priority || item.updatedAt > prior.updatedAt)
      deduped.set(item.itemId, item);
  }
  return [...deduped.values()].sort(
    (a, b) =>
      b.priority - a.priority ||
      b.updatedAt.localeCompare(a.updatedAt) ||
      a.itemId.localeCompare(b.itemId)
  );
}

export function countProviderInbox(items: readonly ProviderInboxItem[]): ProviderInboxCounts {
  return {
    totalActionable: items.filter((item) => item.actionRequiredBy === 'PROVIDER').length,
    waitingOnProvider: items.filter((item) => item.state === 'WAITING_FOR_PROVIDER').length,
    waitingOnSeeker: items.filter((item) => item.state === 'WAITING_FOR_SEEKER').length,
    inProgress: items.filter((item) => item.state === 'IN_PROGRESS').length,
    followUpDue: items.filter((item) => item.state === 'FOLLOW_UP_DUE').length,
    recoveryNeeded: items.filter((item) => item.state === 'RECOVERY_NEEDED').length,
  };
}

export async function getProviderInbox(
  db: SupabaseClient,
  actor: AccountAuthorization,
  providerId: string
): Promise<ProviderInboxItem[]> {
  return appointmentItems(await providerInbox(db, actor, providerId), providerId);
}

function appointmentItems(source: Awaited<ReturnType<typeof providerInbox>>, providerId: string) {
  return projectProviderInbox(
    source.map((item) => {
      const pending = item.state === 'reserved' && !item.reservationExpired;
      const waiting = pending && item.clarification?.status === 'awaiting_seeker_reply';
      return {
        sourceType: 'APPOINTMENT',
        sourceId: item.requestId,
        providerId,
        serviceId: item.serviceId,
        sourceState: item.state,
        state: waiting
          ? 'WAITING_FOR_SEEKER'
          : item.state === 'accepted'
            ? 'IN_PROGRESS'
            : item.state === 'reserved' && item.reservationExpired
              ? 'RECOVERY_NEEDED'
              : item.state,
        createdAt: item.startsAt,
        updatedAt: item.startsAt,
        dueAt: item.reservationExpiresAt,
        provenance: 'whatsmedi_provider_inbox',
        actionRequiredBy: waiting ? 'SEEKER' : pending ? 'PROVIDER' : 'NO_ACTION',
        priority: item.reservationExpired ? 90 : 50,
        nextAction: waiting
          ? 'Await patient reply'
          : pending
            ? item.clarification?.reply
              ? 'Review reply'
              : 'Review request'
            : null,
      };
    })
  );
}

/** Single runtime orchestrator. Unsupported verticals are reported honestly rather than fabricated. */
export async function readProviderInbox(
  db: SupabaseClient,
  actor: AccountAuthorization,
  providerId: string,
  requests?: Awaited<ReturnType<typeof providerInbox>>
): Promise<ProviderInboxRead> {
  const sources: ProviderInboxSourceStatus[] = [];
  let items: ProviderInboxItem[] = [];
  try {
    const sourceRows = requests ?? (await providerInbox(db, actor, providerId));
    items = appointmentItems(sourceRows, providerId);
    if (sourceRows.length && sourceRows.every((row) => row.clarification !== undefined))
      sources.push({ source: 'CLARIFICATION', status: 'AVAILABLE' });
    sources.push({ source: 'APPOINTMENT', status: 'AVAILABLE' });
  } catch (error) {
    sources.push({
      source: 'APPOINTMENT',
      status: 'UNAVAILABLE',
      error: error instanceof Error ? error.message : 'source_unavailable',
    });
  }
  for (const source of [
    'PHARMACY',
    'DIAGNOSTICS',
    'REFERRAL',
    'FOLLOW_UP',
    'CLARIFICATION',
    'FULFILMENT',
  ] as ProviderInboxSource[]) {
    if (sources.some((entry) => entry.source === source)) continue;
    sources.push({
      source,
      status: 'UNAVAILABLE',
      error: 'canonical_persisted_loader_unavailable',
    });
  }
  const projected = projectProviderInbox(items);
  return {
    items: projected,
    sources,
    partial: sources.some((source) => source.status === 'UNAVAILABLE'),
  };
}
import type { SupabaseClient } from '@supabase/supabase-js';
import type { AccountAuthorization } from '../operations/account-authorization';
import { providerInbox } from '../carenetwork/service';
