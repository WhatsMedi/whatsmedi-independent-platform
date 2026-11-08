import { getCurrentAccount, ForbiddenError } from './account';
import { supabaseAdmin } from '@/lib/flows/admin-client';
export type AuthenticatedSeeker = { authUserId: string; accountId: string; personId: string };
export async function requireAuthenticatedSeeker(): Promise<AuthenticatedSeeker> {
  const account = await getCurrentAccount();
  const db = supabaseAdmin();
  const rows = await db.from('whatsmedi_seeker_person_bindings').select('account_id, person_id')
    .eq('account_id', account.accountId).eq('user_id', account.userId)
    .eq('relationship', 'self').eq('status', 'active').limit(2);
  if (rows.error) throw new Error('Seeker binding lookup unavailable');
  if (!rows.data || rows.data.length !== 1) throw new ForbiddenError('Active seeker binding required');
  const personId = rows.data[0].person_id;
  const person = await db.from('whatsmedi_person_accounts').select('person_id')
    .eq('account_id', account.accountId).eq('person_id', personId).eq('status', 'active').maybeSingle();
  if (person.error) throw new Error('Seeker person lookup unavailable');
  if (!person.data) throw new ForbiddenError('Active personal record required');
  const consent = await db.from('whatsmedi_person_authorizations').select('granted_at,expires_at')
    .eq('account_id', account.accountId).eq('person_id', personId)
    .eq('actor_type', 'patient').in('actor_id', [account.userId, personId])
    .eq('relationship', 'self').eq('purpose', 'care_coordination').eq('status', 'active');
  if (consent.error) throw new Error('Seeker consent lookup unavailable');
  const now = Date.now();
  if (!consent.data?.some(row => Date.parse(row.granted_at) <= now && (row.expires_at === null || Date.parse(row.expires_at) > now))) {
    throw new ForbiddenError('Active personal continuity consent required');
  }
  return { authUserId: account.userId, accountId: account.accountId, personId };
}
