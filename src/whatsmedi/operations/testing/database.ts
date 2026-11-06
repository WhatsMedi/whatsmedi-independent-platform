import { createActionDatabase } from '@/whatsmedi/medcaregpt/testing/action-database';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

/** Real on-disk PostgreSQL (PGlite). Only transport/auth fixture infrastructure is synthetic. */
export async function createOperationalDatabase() {
  const fixture = await createActionDatabase();
  await fixture.sql().exec(`
    -- Supabase owns this schema in a real project. The disposable PGlite
    -- fixture models only the bucket/object RLS surface needed to prove that
    -- a private Health Vault bucket remains denied even beside a broad client
    -- policy; it never creates a public URL or object transport.
    create schema storage;
    create table storage.buckets(
      id text primary key,
      name text not null,
      public boolean not null default false,
      file_size_limit integer,
      allowed_mime_types text[]
    );
    create table storage.objects(
      id uuid primary key default gen_random_uuid(),
      bucket_id text not null references storage.buckets(id),
      name text not null,
      owner uuid
    );
    alter table storage.objects enable row level security;
    create table if not exists auth.users(id uuid primary key,phone text,phone_confirmed_at timestamptz);
    alter table accounts add column owner_user_id uuid references auth.users(id);
    create table profiles(user_id uuid primary key references auth.users(id),account_id uuid references accounts(id),account_role text);
    do $$ begin
      create type account_role_enum as enum ('owner','admin','agent','viewer');
    exception when duplicate_object then null;
    end $$;
    create function auth.uid() returns uuid language sql as 'select null::uuid';
    create function is_account_member(target_account_id uuid, min_role account_role_enum default 'viewer') returns boolean
    language sql stable security definer set search_path = public
    as $$ select auth.role() = 'service_role' or exists (
      select 1 from profiles p where p.user_id = auth.uid() and p.account_id = target_account_id
    ) $$;
    alter table contacts alter column id set default gen_random_uuid();
    alter table contacts add column user_id uuid references auth.users(id);
    create table conversations(id uuid primary key default gen_random_uuid(),account_id uuid references accounts(id),user_id uuid references auth.users(id),contact_id uuid references contacts(id));
    create table messages(id uuid primary key default gen_random_uuid(),conversation_id uuid references conversations(id),sender_type text,status text);
    alter table contacts add column wa_user_id text;
    alter table messages add column message_id text, add column content_text text;
    create table whatsapp_config(account_id uuid references accounts(id),phone_number_id text,status text);
  `);
  for (const name of [
    // Health OS ingest ledger and guarded record/snapshot RPCs are required
    // by the canonical Vault and processing-authority fixtures below.
    '20260927090000_whatsmedi_health_os_transactions.sql',
    '048_whatsmedi_crm_actions.sql',
    '20260926120000_whatsmedi_operational_spines.sql',
    '20260926121000_whatsmedi_one_value_foundation.sql',
    '20260926122000_whatsmedi_crm_authorized_transactions.sql',
    '20260926123000_whatsmedi_signed_provider_handoff.sql',
    '20260926140000_whatsmedi_journey_attribution.sql',
    '20261006120000_whatsmedi_b2b_table_privileges.sql',
    // B1 contracts are included only in this disposable PGlite fixture. This
    // verifies their RPC/table dependencies without applying them to M5 or a
    // hosted Supabase project.
    '20261015130000_whatsmedi_universal_provider_activation.sql',
    '20261015133000_whatsmedi_provider_credential_review.sql',
    '20261015151500_whatsmedi_carecircle_m1.sql',
    '20261015160000_whatsmedi_provider_security_lifecycle_corrections.sql',
  ]) {
    await fixture
      .sql()
      .exec(
        (
          await readFile(
            join(process.cwd(), 'supabase/migrations', name),
            'utf8'
          )
        ).replace(/^\uFEFF/, '')
      );
  }
  return fixture;
}
