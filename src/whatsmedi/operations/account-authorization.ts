import type { SupabaseClient } from '@supabase/supabase-js';
import {
  ForbiddenError,
  UnauthorizedError,
} from '@/lib/auth/account';
import {
  hasMinRole,
  isAccountRole,
  type AccountRole,
} from '@/lib/auth/roles';
import { badRequest } from '@/lib/api/v1/respond';

const granted = new WeakSet<object>();
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Proof that this process loaded the actor's profile and decided the
 * account. A service-role client and a caller-supplied UUID are not proof.
 */
export interface AccountAuthorization {
  readonly accountId: string;
  readonly userId: string;
  readonly role: AccountRole;
}

export function isAccountAuthorization(
  value: unknown
): value is AccountAuthorization {
  return typeof value === 'object' && value !== null && granted.has(value);
}

function uuidOrReject(value: unknown, message: string) {
  if (typeof value !== 'string' || !uuid.test(value)) throw badRequest(message);
  return value;
}

/**
 * Canonical Gate 2 account decision.
 *
 * Authenticated user → profile membership → role → requested account.
 * The returned account is always the profile account.
 */
export async function authorizeAccountAccess(
  db: SupabaseClient,
  input: {
    userId: string | null | undefined;
    requestedAccountId?: unknown;
    minimumRole?: AccountRole;
  }
): Promise<AccountAuthorization> {
  if (input.userId == null || input.userId === '')
    throw new UnauthorizedError('Authenticated actor required');
  const userId = uuidOrReject(input.userId, 'Malformed account context');
  const { data, error } = await db
    .from('profiles')
    .select('account_id, account_role')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw new ForbiddenError('Could not load account membership');
  if (!data?.account_id || !data.account_role)
    throw new ForbiddenError('Account membership required');
  if (!isAccountRole(data.account_role))
    throw new ForbiddenError('Unknown account role');
  const minimum = input.minimumRole ?? 'agent';
  if (!hasMinRole(data.account_role, minimum))
    throw new ForbiddenError('Insufficient role');
  if (input.requestedAccountId != null && input.requestedAccountId !== '') {
    const requested = uuidOrReject(
      input.requestedAccountId,
      'Malformed account context'
    );
    if (requested !== data.account_id)
      throw new ForbiddenError('Cross-account access denied');
  }
  const authorization: AccountAuthorization = Object.freeze({
    accountId: data.account_id,
    userId,
    role: data.account_role,
  });
  granted.add(authorization);
  return authorization;
}
