import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

const migration = 'supabase/migrations/20261104113000_whatsmedi_provider_experience_context_recovery.sql';

describe('Gate 5 provider-experience context recovery', () => {
  let db: PGlite;
  const accountId = randomUUID();
  const ownerId = randomUUID();
  const staffId = randomUUID();
  const foreignAccountId = randomUUID();
  const foreignOwnerId = randomUUID();
  const providerId = randomUUID();

  beforeEach(async () => {
    db = new PGlite();
    await db.waitReady;
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role;
      create schema auth;
      create function auth.role() returns text language sql stable as $$
        select coalesce(nullif(current_setting('wm_test.role', true), ''), 'service_role')
      $$;
      create type account_role_enum as enum ('owner', 'admin', 'agent', 'viewer');
      create table public.accounts(id uuid primary key, owner_user_id uuid not null);
      create table public.profiles(
        user_id uuid primary key,
        account_id uuid not null references public.accounts(id),
        account_role account_role_enum not null
      );
      create table public.whatsmedi_organisations(
        id uuid primary key,
        account_id uuid not null unique references public.accounts(id),
        name text not null
      );
      create table public.whatsmedi_providers(
        id uuid primary key,
        account_id uuid not null references public.accounts(id),
        user_id uuid not null,
        active boolean not null
      );
      create table public.whatsmedi_ai_audit(
        id uuid primary key default gen_random_uuid(),
        account_id uuid not null references public.accounts(id),
        correlation_id text,
        action text not null,
        metadata jsonb not null default '{}'::jsonb
      );
      create function public.whatsmedi_require_operator(
        p_account uuid,
        p_actor uuid,
        p_owner boolean default false
      ) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
      begin
        if auth.role() is distinct from 'service_role' then
          raise exception 'Service boundary required' using errcode = '42501';
        end if;
        if not exists (
          select 1 from public.profiles profile
          join public.accounts account on account.id = profile.account_id
          where profile.account_id = p_account
            and profile.user_id = p_actor
            and profile.account_role::text in ('owner', 'admin', 'agent')
            and (not p_owner or (profile.account_role::text = 'owner' and account.owner_user_id = p_actor))
        ) then
          raise exception 'Account role denied' using errcode = '42501';
        end if;
      end $$;
      create function public.whatsmedi_require_permission(
        p_account uuid,
        p_actor uuid,
        p_permission text
      ) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
      begin
        perform public.whatsmedi_require_operator(p_account, p_actor, false);
        if p_permission is distinct from 'workspace:read' then
          raise exception 'Permission denied' using errcode = '42501';
        end if;
      end $$;
    `);
    await db.exec(await readFile(migration, 'utf8'));
    await db.query(
      'insert into public.accounts(id, owner_user_id) values($1, $2), ($3, $4)',
      [accountId, ownerId, foreignAccountId, foreignOwnerId],
    );
    await db.query(
      "insert into public.profiles(user_id, account_id, account_role) values($1, $2, 'owner'), ($3, $2, 'admin'), ($4, $5, 'owner')",
      [ownerId, accountId, staffId, foreignOwnerId, foreignAccountId],
    );
    await db.query(
      'insert into public.whatsmedi_organisations(id, account_id, name) values($1, $2, $3)',
      [randomUUID(), accountId, 'SYNTHETIC Gate 5 provider'],
    );
    await db.query(
      'insert into public.whatsmedi_providers(id, account_id, user_id, active) values($1, $2, $3, true)',
      [providerId, accountId, ownerId],
    );
  });

  afterEach(async () => {
    await db.close();
  });

  const context = (actorId: string, action = 'context') =>
    db.query<{ value: { providerId?: string | null; denied?: string } }>(
      'select public.whatsmedi_provider_experience($1, $2, $3, $4::jsonb) as value',
      [accountId, actorId, action, JSON.stringify({ correlationId: `synthetic-${action}` })],
    );

  it('derives the active provider only from the server-side account and actor', async () => {
    const result = await context(ownerId);
    expect(result.rows[0].value).toEqual({ providerId });
    const audit = await db.query<{ n: number }>(
      "select count(*)::int as n from public.whatsmedi_ai_audit where action = 'gate2.provider.context' and metadata->>'decision' = 'allowed'",
    );
    expect(audit.rows[0].n).toBe(1);
  });

  it('returns no provider authority for a same-account staff actor without an active provider', async () => {
    const result = await context(staffId);
    expect(result.rows[0].value).toEqual({ providerId: null });
  });

  it('denies a foreign tenant actor before a provider identity can be resolved', async () => {
    await expect(context(foreignOwnerId)).rejects.toThrow(/Account role denied/);
  });

  it('fails closed for non-context historical actions rather than emulating unavailable foundations', async () => {
    await expect(context(ownerId, 'ledger')).rejects.toThrow(/action unavailable/i);
  });

  it('denies non-service-role execution', async () => {
    await db.query("select set_config('wm_test.role', 'authenticated', false)");
    await expect(context(ownerId)).rejects.toThrow(/Service boundary required/);
  });
});
