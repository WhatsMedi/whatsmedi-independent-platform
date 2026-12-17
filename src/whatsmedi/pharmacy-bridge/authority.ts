import {
  createHash,
  createHmac,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  getCurrentAccount,
  UnauthorizedError,
  ForbiddenError,
} from '@/lib/auth/account';
import { supabaseAdmin } from '@/lib/automations/admin-client';
export class BridgeError extends Error {
  constructor(
    public readonly code: string,
    public readonly status = 403
  ) {
    super(code);
  }
}
export const digest = (value: string | Uint8Array) =>
  createHash('sha256').update(value).digest('hex');
export type Principal = {
  accountId: string;
  customerId: string;
  personId: string;
  sessionHash: string;
};
export type Binding = {
  id: string;
  account_id: string;
  provider_id: string;
  branch_id: string;
  issuer: string;
  waba_id: string;
  phone_number_id: string;
  secret_ref: string;
  active: boolean;
};
export type UploadGrant = Principal & {
  id: string;
  bindingId: string;
  requestId: string;
  expiresAt: number;
};
export const isUuid = (value: unknown): value is string =>
  typeof value === 'string' &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
export function secretFor(b: Binding) {
  if (!/^WHATSMEDI_BRIDGE_KEY_[A-Z0-9_]+$/.test(b.secret_ref))
    throw new BridgeError('binding_config_invalid', 503);
  const secret = process.env[b.secret_ref];
  if (!secret || secret.length < 32)
    throw new BridgeError('binding_unavailable', 503);
  return secret;
}
export function issueGrant(
  p: Principal,
  bindingId: string,
  secret: string,
  now = Date.now()
) {
  if (secret.length < 32) throw new BridgeError('weak_grant_key', 503);
  const grant: UploadGrant = {
    ...p,
    id: randomUUID(),
    requestId: randomUUID(),
    bindingId,
    expiresAt: now + 600_000,
  };
  const payload = Buffer.from(JSON.stringify(grant)).toString('base64url');
  return {
    grant,
    token:
      payload +
      '.' +
      createHmac('sha256', secret).update(payload).digest('base64url'),
  };
}
export function verifyGrant(
  token: string,
  p: Principal,
  bindingId: string,
  secret: string,
  now = Date.now()
): UploadGrant {
  if (secret.length < 32 || token.length > 4096)
    throw new BridgeError('upload_denied');
  const parts = token.split('.');
  if (
    parts.length !== 2 ||
    parts.some((x) => !x || !/^[A-Za-z0-9_-]+$/.test(x))
  )
    throw new BridgeError('upload_denied');
  const expected = createHmac('sha256', secret).update(parts[0]).digest(),
    received = Buffer.from(parts[1], 'base64url');
  if (
    received.length !== expected.length ||
    !timingSafeEqual(received, expected)
  )
    throw new BridgeError('upload_denied');
  let g: UploadGrant;
  try {
    g = JSON.parse(Buffer.from(parts[0], 'base64url').toString());
  } catch {
    throw new BridgeError('upload_denied');
  }
  if (
    !g ||
    g.accountId !== p.accountId ||
    g.customerId !== p.customerId ||
    g.personId !== p.personId ||
    g.sessionHash !== p.sessionHash ||
    g.bindingId !== bindingId ||
    !Number.isSafeInteger(g.expiresAt) ||
    g.expiresAt <= now ||
    g.expiresAt > now + 600_000 ||
    !isUuid(g.id) ||
    !isUuid(g.requestId)
  )
    throw new BridgeError('upload_denied');
  return g;
}
export async function principal(): Promise<{
  p: Principal;
  db: SupabaseClient;
}> {
  const ctx = await getCurrentAccount(),
    db = supabaseAdmin();
  const { data: session, error: se } = await ctx.supabase.auth.getSession();
  if (se || !session.session?.access_token)
    throw new BridgeError('authentication_required', 401);
  // The account context already verifies the signed-in user with getUser().
  // Resolve the consent-bound person through the original server-only bridge
  // contract. The contact-based, auth.uid()-dependent legacy resolver is
  // incompatible with an administrative client and must not be a fallback.
  if (!isUuid(ctx.accountId) || !isUuid(ctx.userId))
    throw new BridgeError('identity_scope_denied');
  const personId = await rpc(db, 'wm_bridge_customer_person', {
    p_account: ctx.accountId,
    p_customer: ctx.userId,
  });
  if (!isUuid(personId))
    throw new BridgeError('customer_consent_required');
  return {
    db,
    p: {
      accountId: ctx.accountId,
      customerId: ctx.userId,
      personId,
      sessionHash: digest(session.session.access_token),
    },
  };
}
export async function binding(
  db: SupabaseClient,
  id: unknown,
  account?: string
): Promise<Binding> {
  if (!isUuid(id)) throw new BridgeError('binding_denied');
  let query = db
    .from('wm_bridge_bindings')
    .select('*')
    .eq('id', id)
    .eq('active', true);
  if (account) query = query.eq('account_id', account);
  const { data, error } = await query.maybeSingle();
  if (error || !data) throw new BridgeError('binding_denied');
  return data as Binding;
}
export function requireSameOrigin(r: Request) {
  // Next/proxies may reconstruct an internal request URL. The configured
  // application origin is trusted; client forwarded headers never define it.
  const expected = new URL(process.env.NEXT_PUBLIC_SITE_URL || r.url).origin;
  if (r.headers.get('origin') !== expected)
    throw new BridgeError('origin_denied');
}
export async function readBounded(r: Request, limit: number) {
  const reader = r.body?.getReader();
  if (!reader) throw new BridgeError('body_required', 400);
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new BridgeError('body_too_large', 413);
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.byteLength;
  }
  return bytes;
}
export function failure(e: unknown) {
  const auth = e instanceof UnauthorizedError || e instanceof ForbiddenError;
  return Response.json(
    {
      ok: false,
      error:
        e instanceof BridgeError
          ? e.code
          : auth
            ? 'authentication_or_authorization_denied'
            : 'bridge_unavailable',
    },
    {
      status: e instanceof BridgeError ? e.status : auth ? e.status : 503,
      headers: { 'Cache-Control': 'no-store' },
    }
  );
}
export async function rpc(
  db: SupabaseClient,
  name: string,
  args: Record<string, unknown>
) {
  const { data, error } = await db.rpc(name, args);
  if (error) {
    const status =
      error.code === '42501'
        ? 403
        : error.code === '23505'
          ? 409
          : error.code === '22023'
            ? 400
            : 503;
    throw new BridgeError(
      status === 503 ? 'bridge_unavailable' : 'command_denied',
      status
    );
  }
  return data;
}
