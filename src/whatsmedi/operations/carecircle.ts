import type { SupabaseClient } from '@supabase/supabase-js';
import { OperationalError, type Operator } from './service';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function text(value: unknown, label: string, max: number) {
  if (typeof value !== 'string' || value.trim().length === 0 || value.trim().length > max)
    throw new OperationalError(`${label} required`, '22023');
  return value.trim();
}
function identifier(value: unknown, label: string) {
  if (typeof value !== 'string' || !uuid.test(value)) throw new OperationalError(`${label} required`, '22023');
  return value;
}
async function ownedProvider(db: SupabaseClient, actor: Operator) {
  const provider = await db.from('whatsmedi_providers').select('id').eq('account_id', actor.accountId).eq('user_id', actor.userId).single();
  if (provider.error || !provider.data) throw new OperationalError('Owned provider required', '42501');
  return provider.data.id as string;
}

export async function createCareCircle(db: SupabaseClient, actor: Operator, input: { name: unknown; description?: unknown; branding?: unknown }) {
  const name = text(input.name, 'CareCircle name', 120);
  const description = input.description == null || input.description === '' ? '' : text(input.description, 'CareCircle description', 1000);
  const branding = input.branding && typeof input.branding === 'object' && !Array.isArray(input.branding) ? input.branding : {};
  const { data, error } = await db.rpc('whatsmedi_care_circle_create', { p_account: actor.accountId, p_actor: actor.userId, p_name: name, p_description: description, p_branding: branding });
  if (error) throw new OperationalError(error.message, error.code);
  return data;
}

export async function inviteToCareCircle(db: SupabaseClient, actor: Operator, circleId: unknown, providerId: unknown) {
  const { data, error } = await db.rpc('whatsmedi_care_circle_invite', { p_account: actor.accountId, p_actor: actor.userId, p_circle: identifier(circleId, 'CareCircle'), p_target: identifier(providerId, 'Provider') });
  if (error) throw new OperationalError(error.message, error.code);
  return data;
}

export async function decideCareCircleInvitation(db: SupabaseClient, actor: Operator, invitationId: unknown, decision: unknown, reason?: unknown) {
  if (decision !== 'accept' && decision !== 'decline') throw new OperationalError('Invitation decision required', '22023');
  const { data, error } = await db.rpc('whatsmedi_care_circle_decide', { p_account: actor.accountId, p_actor: actor.userId, p_invitation: identifier(invitationId, 'Invitation'), p_decision: decision, p_reason: typeof reason === 'string' ? reason.slice(0, 500) : null });
  if (error) throw new OperationalError(error.message, error.code);
  return data;
}

export async function leaveCareCircle(db: SupabaseClient, actor: Operator, circleId: unknown) {
  const providerId = await ownedProvider(db, actor);
  const { data, error } = await db.rpc('whatsmedi_care_circle_remove_member', { p_account: actor.accountId, p_actor: actor.userId, p_circle: identifier(circleId, 'CareCircle'), p_member: providerId, p_voluntary: true });
  if (error) throw new OperationalError(error.message, error.code);
  return data;
}

export async function revokeCareCircleMember(db: SupabaseClient, actor: Operator, circleId: unknown, providerId: unknown) {
  const { data, error } = await db.rpc('whatsmedi_care_circle_remove_member', { p_account: actor.accountId, p_actor: actor.userId, p_circle: identifier(circleId, 'CareCircle'), p_member: identifier(providerId, 'Provider'), p_voluntary: false });
  if (error) throw new OperationalError(error.message, error.code);
  return data;
}

/** Account-scoped metadata projection. It intentionally contains no CRM, patient or operational data. */
export async function careCircleStatus(db: SupabaseClient, actor: Operator) {
  const providerId = await ownedProvider(db, actor);
  const [owned, memberships, invitations] = await Promise.all([
    db.from('whatsmedi_care_circles').select('id,name,description,branding,status,owner_provider_id,created_at').eq('owner_account_id', actor.accountId),
    db.from('whatsmedi_care_circle_memberships').select('id,care_circle_id,member_provider_id,role,joined_at,left_at').eq('member_account_id', actor.accountId).eq('member_provider_id', providerId),
    db.from('whatsmedi_care_circle_invitations').select('id,care_circle_id,status,created_at,decision_reason').eq('invited_account_id', actor.accountId).eq('invited_provider_id', providerId),
  ]);
  if (owned.error || memberships.error || invitations.error) throw new OperationalError('CareCircle status unavailable', '22000');
  return { providerId, owned: owned.data ?? [], memberships: (memberships.data ?? []).filter((membership) => !membership.left_at), invitations: invitations.data ?? [] };
}
