import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createActionDatabase } from '../medcaregpt/testing/action-database';

const migration =
  'supabase/migrations/20261105050000_whatsmedi_provider_category_prerequisites.sql';

describe('provider category prerequisites', () => {
  let fixture: Awaited<ReturnType<typeof createActionDatabase>>;

  beforeAll(async () => {
    fixture = await createActionDatabase();
    await fixture.sql().exec(`
      create table public.whatsmedi_providers (
        account_id uuid not null references public.accounts(id),
        id uuid not null,
        primary key (account_id, id)
      );
    `);
    const sql = await readFile(migration, 'utf8');
    await fixture.sql().exec(sql);
    // The migration is forward-only in production, but replay here proves its
    // guarded create/seed clauses do not widen the authority surface.
    await fixture.sql().exec(sql);
  });

  afterAll(async () => {
    await fixture.close();
  });

  it('creates the authoritative taxonomy and non-live activation profile shape', async () => {
    const catalog = await fixture.sql().query<{ code: string }>(
      'select code from public.whatsmedi_provider_types order by code'
    );
    expect(catalog.rows.map((row) => row.code)).toEqual([
      'AMBULANCE_SERVICE',
      'CLINIC',
      'DENTIST',
      'DIAGNOSTIC_LAB',
      'DOCTOR',
      'HOMECARE',
      'HOMECARE_AGENCY',
      'HOSPITAL',
      'IMAGING_CENTRE',
      'MENTAL_HEALTH_PROFESSIONAL',
      'NURSING_PROVIDER',
      'PHARMACY',
      'PHYSIOTHERAPIST',
      'WELLNESS',
    ]);

    const columns = await fixture.sql().query<{ column_name: string }>(
      `select column_name
         from information_schema.columns
        where table_schema = 'public'
          and table_name = 'whatsmedi_provider_activation_profiles'
        order by ordinal_position`
    );
    expect(columns.rows.map((row) => row.column_name)).toEqual([
      'account_id',
      'provider_id',
      'provider_type',
      'private_presence_path',
      'lifecycle_state',
      'public_listing_enabled',
      'regulated_services_enabled',
      'created_at',
      'updated_at',
      'verification_status',
      'verification_decided_by',
      'verification_decided_at',
      'verification_reason',
    ]);
  });

  it('denies public table access and refuses a public or regulated activation state', async () => {
    const privileges = await fixture.sql().query<{
      role_name: string;
      provider_types_select: boolean;
      activation_insert: boolean;
    }>(
      `select role_name,
              has_table_privilege(role_name, 'public.whatsmedi_provider_types', 'select') as provider_types_select,
              has_table_privilege(role_name, 'public.whatsmedi_provider_activation_profiles', 'insert') as activation_insert
         from (values ('anon'), ('authenticated'), ('service_role')) as roles(role_name)
         order by role_name`
    );
    expect(privileges.rows).toEqual([
      {
        role_name: 'anon',
        provider_types_select: false,
        activation_insert: false,
      },
      {
        role_name: 'authenticated',
        provider_types_select: false,
        activation_insert: false,
      },
      {
        role_name: 'service_role',
        provider_types_select: true,
        activation_insert: true,
      },
    ]);

    const rls = await fixture.sql().query<{
      relname: string;
      relrowsecurity: boolean;
    }>(
      `select relname, relrowsecurity
         from pg_class
        where oid in (
          'public.whatsmedi_provider_types'::regclass,
          'public.whatsmedi_provider_activation_profiles'::regclass
        )
        order by relname`
    );
    expect(rls.rows).toEqual([
      { relname: 'whatsmedi_provider_activation_profiles', relrowsecurity: true },
      { relname: 'whatsmedi_provider_types', relrowsecurity: true },
    ]);

    const accountId = randomUUID();
    const providerId = randomUUID();
    await fixture.sql().query('insert into public.accounts(id) values($1)', [
      accountId,
    ]);
    await fixture.sql().query(
      'insert into public.whatsmedi_providers(account_id,id) values($1,$2)',
      [accountId, providerId]
    );
    await expect(
      fixture.sql().query(
        `insert into public.whatsmedi_provider_activation_profiles(
           account_id, provider_id, provider_type, private_presence_path,
           lifecycle_state, public_listing_enabled
         ) values($1,$2,'CLINIC',$3,'pending_review',true)`,
        [accountId, providerId, `/provider/${providerId}`]
      )
    ).rejects.toThrow();
    await expect(
      fixture.sql().query(
        `insert into public.whatsmedi_provider_activation_profiles(
           account_id, provider_id, provider_type, private_presence_path,
           lifecycle_state, regulated_services_enabled
         ) values($1,$2,'CLINIC',$3,'pending_review',true)`,
        [accountId, providerId, `/provider/${providerId}`]
      )
    ).rejects.toThrow();
  });

  it('does not add a browser-callable activation or verification authority', async () => {
    const functions = await fixture.sql().query<{ proname: string }>(
      `select proname
         from pg_proc
        where pronamespace = 'public'::regnamespace
          and proname in (
            'whatsmedi_provider_activation',
            'whatsmedi_provider_verification_decide'
          )`
    );
    expect(functions.rows).toEqual([]);
  });
});
