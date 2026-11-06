import { createClient } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import { ForbiddenError, UnauthorizedError } from './account';
export type AuthenticatedSeeker = { authUserId: string; accountId: string; personId: string };
export async function requireAuthenticatedSeeker(): Promise<AuthenticatedSeeker> {
  const sessionClient = await createClient(); const { data, error } = await sessionClient.auth.getUser();
  if (error || !data.user) throw new UnauthorizedError();
  const rows = await supabaseAdmin().from('whatsmedi_seeker_person_bindings').select('account_id, person_id').eq('user_id', data.user.id).eq('relationship','self').eq('status','active').limit(2);
  if (rows.error) throw new ForbiddenError('Seeker binding unavailable');
  if (!rows.data || rows.data.length !== 1) throw new ForbiddenError('Active seeker binding required');
  return { authUserId: data.user.id, accountId: rows.data[0].account_id, personId: rows.data[0].person_id };
}
