import { requireRole, UnauthorizedError } from '@/lib/auth/account';
import { supabaseAdmin } from '@/lib/flows/admin-client';
import { authorizeAccountAccess } from '@/whatsmedi/operations/account-authorization';
import { redirect } from 'next/navigation';
export async function requireProviderPage() {
  try {
    return await requireRole('agent');
  } catch (error) {
    if (error instanceof UnauthorizedError) redirect('/login?next=/provider');
    throw error;
  }
}

/** Session role is not enough. Re-read membership before any service-role query. */
export async function requireAuthorizedProvider() {
  const session = await requireProviderPage();
  const db = supabaseAdmin();
  const authorization = await authorizeAccountAccess(db, {
    userId: session.userId,
    requestedAccountId: session.accountId,
    minimumRole: 'agent',
  });
  return { db, authorization };
}
