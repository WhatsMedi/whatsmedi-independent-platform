import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { createOperationalDatabase } from '../operations/testing/database';

const migrations = [
  'supabase/migrations/20261103112247_health_os_reconciliation.sql',
  'supabase/migrations/20261105003000_health_vault_document_provenance.sql',
  'supabase/migrations/20261105010000_caregiver_authority.sql',
  'supabase/migrations/20261105020000_whatsmedi_medication_reminders.sql',
  'supabase/migrations/20261105030000_health_os_engagement_candidates.sql',
  'supabase/migrations/20261105060000_seeker_person_session_binding.sql',
] as const;

describe('Core adult seeker local migration chain', () => {
  let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;

  beforeAll(async () => {
    fixture = await createOperationalDatabase();
    for (const migration of migrations) {
      await fixture.sql().exec(await readFile(migration, 'utf8'));
    }
  }, 30_000);

  afterAll(async () => {
    if (fixture) await fixture.close();
  });

  it('installs all private adult-seeker contracts with RLS enabled', async () => {
    const result = await fixture.sql().query<{
      relname: string;
      relrowsecurity: boolean;
    }>(
      `select relname,relrowsecurity
       from pg_class
       where oid = any(array[
         'public.whatsmedi_health_document_versions'::regclass,
         'public.whatsmedi_caregiver_grants'::regclass,
         'public.whatsmedi_medication_reminder_rules'::regclass,
         'public.whatsmedi_health_engagement_candidates'::regclass,
         'public.whatsmedi_seeker_person_sessions'::regclass
       ])
       order by relname`
    );
    expect(result.rows).toEqual([
      { relname: 'whatsmedi_caregiver_grants', relrowsecurity: true },
      { relname: 'whatsmedi_health_document_versions', relrowsecurity: true },
      {
        relname: 'whatsmedi_health_engagement_candidates',
        relrowsecurity: true,
      },
      {
        relname: 'whatsmedi_medication_reminder_rules',
        relrowsecurity: true,
      },
      {
        relname: 'whatsmedi_seeker_person_sessions',
        relrowsecurity: true,
      },
    ]);
  });

  it('keeps the new write and read RPCs service-role-only', async () => {
    const result = await fixture.sql().query<{
      name: string;
      anon: boolean;
      authenticated: boolean;
      service: boolean;
    }>(
      `select * from (values
        ('caregiver_apply',
          has_function_privilege('anon','public.whatsmedi_caregiver_apply(uuid,uuid,text,text,jsonb,text)','execute'),
          has_function_privilege('authenticated','public.whatsmedi_caregiver_apply(uuid,uuid,text,text,jsonb,text)','execute'),
          has_function_privilege('service_role','public.whatsmedi_caregiver_apply(uuid,uuid,text,text,jsonb,text)','execute')),
        ('caregiver_assert_scope',
          has_function_privilege('anon','public.whatsmedi_caregiver_assert_scope(uuid,uuid,uuid,text)','execute'),
          has_function_privilege('authenticated','public.whatsmedi_caregiver_assert_scope(uuid,uuid,uuid,text)','execute'),
          has_function_privilege('service_role','public.whatsmedi_caregiver_assert_scope(uuid,uuid,uuid,text)','execute')),
        ('reminder_apply',
          has_function_privilege('anon','public.whatsmedi_medication_reminder_apply(uuid,uuid,text,text,jsonb,text)','execute'),
          has_function_privilege('authenticated','public.whatsmedi_medication_reminder_apply(uuid,uuid,text,text,jsonb,text)','execute'),
          has_function_privilege('service_role','public.whatsmedi_medication_reminder_apply(uuid,uuid,text,text,jsonb,text)','execute')),
        ('reminder_caregiver_snapshot',
          has_function_privilege('anon','public.whatsmedi_medication_reminder_caregiver_snapshot(uuid,uuid,uuid)','execute'),
          has_function_privilege('authenticated','public.whatsmedi_medication_reminder_caregiver_snapshot(uuid,uuid,uuid)','execute'),
          has_function_privilege('service_role','public.whatsmedi_medication_reminder_caregiver_snapshot(uuid,uuid,uuid)','execute')),
        ('engagement_apply',
          has_function_privilege('anon','public.whatsmedi_health_engagement_apply(uuid,uuid,text,text,jsonb,text)','execute'),
          has_function_privilege('authenticated','public.whatsmedi_health_engagement_apply(uuid,uuid,text,text,jsonb,text)','execute'),
          has_function_privilege('service_role','public.whatsmedi_health_engagement_apply(uuid,uuid,text,text,jsonb,text)','execute')),
        ('seeker_session_resolve',
          has_function_privilege('anon','public.whatsmedi_seeker_person_session_resolve(uuid,uuid,text,text)','execute'),
          has_function_privilege('authenticated','public.whatsmedi_seeker_person_session_resolve(uuid,uuid,text,text)','execute'),
          has_function_privilege('service_role','public.whatsmedi_seeker_person_session_resolve(uuid,uuid,text,text)','execute'))
      ) as grants(name,anon,authenticated,service)
      order by name`
    );
    expect(result.rows).toEqual([
      { name: 'caregiver_apply', anon: false, authenticated: false, service: true },
      { name: 'caregiver_assert_scope', anon: false, authenticated: false, service: true },
      { name: 'engagement_apply', anon: false, authenticated: false, service: true },
      { name: 'reminder_apply', anon: false, authenticated: false, service: true },
      { name: 'reminder_caregiver_snapshot', anon: false, authenticated: false, service: true },
      { name: 'seeker_session_resolve', anon: false, authenticated: false, service: true },
    ]);
  });
});
