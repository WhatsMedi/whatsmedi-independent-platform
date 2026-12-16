import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { PersonId } from '../identity/types';
import { authorizeAccountAccess } from '../operations/account-authorization';
import { operate } from '../operations/service';
import { createOperationalDatabase } from '../operations/testing/database';
import {
  HealthVaultError,
  HealthVaultService,
  type HealthVaultCommandResult,
} from './document-vault';
import { SupabaseHealthVaultRepository } from './supabase-document-vault-repository';

const sha = (character: string) => character.repeat(64);

describe('Health Vault private document provenance (local PostgreSQL)', () => {
  let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
  let service: HealthVaultService;
  let account: string;
  let user: string;
  let actor: Awaited<ReturnType<typeof authorizeAccountAccess>>;
  let person: PersonId;
  let registered: HealthVaultCommandResult;
  const scannerAuthorityId = 'synthetic-local-scanner';

  async function createAuthorizedPerson(label: string) {
    const nextAccount = randomUUID();
    const nextUser = randomUUID();
    await fixture
      .sql()
      .query(
        "insert into auth.users(id,phone,phone_confirmed_at) values($1,$2,now())",
        [nextUser, `910000${Math.floor(Math.random() * 1000000).toString().padStart(6, '0')}`]
      );
    await fixture
      .sql()
      .query('insert into accounts(id,owner_user_id) values($1,$2)', [
        nextAccount,
        nextUser,
      ]);
    await fixture
      .sql()
      .query("insert into profiles(user_id,account_id,account_role) values($1,$2,'owner')", [
        nextUser,
        nextAccount,
      ]);
    const nextActor = await authorizeAccountAccess(fixture.db, {
      userId: nextUser,
    });
    await operate(fixture.db, nextActor, randomUUID(), 'provision', {
      displayName: `SYNTHETIC ${label} provider`,
      organisationName: `SYNTHETIC ${label} organisation`,
      clinicName: `SYNTHETIC ${label} clinic`,
    });
    const entry = await operate(fixture.db, nextActor, randomUUID(), 'entry', {
      name: `SYNTHETIC ${label} person`,
      phone: `911${Math.floor(Math.random() * 1000000000).toString().padStart(9, '0')}`,
    });
    const nextPerson = entry.personId as PersonId;
    await operate(fixture.db, nextActor, randomUUID(), 'consent', {
      personId: nextPerson,
      purpose: 'care_coordination',
      channel: 'synthetic_local_fixture',
      evidenceReference: 'synthetic-health-vault',
    });
    return { account: nextAccount, user: nextUser, actor: nextActor, person: nextPerson };
  }

  function privateKey(accountId = account, personId = person) {
    return `health-vault/${accountId}/${personId}/${randomUUID()}`;
  }

  beforeAll(async () => {
    fixture = await createOperationalDatabase();
    await fixture
      .sql()
      .exec(
        await readFile(
          'supabase/migrations/20261103112247_health_os_reconciliation.sql',
          'utf8'
        )
      );
    await fixture
      .sql()
      .exec(
        await readFile(
          'supabase/migrations/20261105003000_health_vault_document_provenance.sql',
          'utf8'
        )
      );
    ({ account, user, actor, person } = await createAuthorizedPerson('vault'));
    const reviewer = randomUUID();
    await fixture
      .sql()
      .query(
        "insert into auth.users(id,phone,phone_confirmed_at) values($1,'910000000777',now())",
        [reviewer]
      );
    await fixture
      .sql()
      .query("insert into profiles(user_id,account_id,account_role) values($1,$2,'admin')", [
        reviewer,
        account,
      ]);
    await expect(
      fixture
        .sql()
        .query(
          "insert into public.whatsmedi_health_vault_scanner_authorities(authority_id,account_id,attestor_user_id,approved_by) values('invalid-self-approved-scanner',$1,$2,$2)",
          [account, user]
        )
    ).rejects.toThrow();
    await fixture
      .sql()
      .query(
        "insert into public.whatsmedi_health_vault_scanner_authorities(authority_id,account_id,attestor_user_id,approved_by) values($1,$2,$3,$4)",
        [scannerAuthorityId, account, user, reviewer]
      );
    service = new HealthVaultService(
      new SupabaseHealthVaultRepository(fixture.db)
    );
  }, 30000);

  afterAll(async () => {
    if (fixture) await fixture.close();
  });

  it('durably registers one private PDF version and replays its exact idempotency result after restart', async () => {
    const commandKey = `vault-register-${randomUUID()}`;
    const input = {
      personId: person,
      commandKey,
      documentType: 'report' as const,
      title: 'SYNTHETIC lab report',
      storageKey: privateKey(),
      sha256: sha('a'),
      mimeType: 'application/pdf' as const,
      byteSize: 1024,
      documentDate: '2026-11-05',
    };
    registered = await service.register(actor, input);
    expect(registered).toMatchObject({
      replayed: false,
      scanStatus: 'pending_scan',
    });
    const replay = await service.register(actor, input);
    expect(replay).toEqual({ ...registered, replayed: true });
    await expect(
      service.register(actor, { ...input, title: 'SYNTHETIC altered title' })
    ).rejects.toMatchObject({ code: '23505' } satisfies Partial<HealthVaultError>);

    await fixture.reopen();
    const freshActor = await authorizeAccountAccess(fixture.db, { userId: user });
    const snapshot = await service.read(freshActor, person);
    expect(snapshot.documents).toEqual([
      expect.objectContaining({
        id: registered.documentId,
        title: 'SYNTHETIC lab report',
        extractionStatus: 'not_processed',
      }),
    ]);
    expect(snapshot.versions).toEqual([
      expect.objectContaining({
        id: registered.versionId,
        documentId: registered.documentId,
        sha256: sha('a'),
        scanStatus: 'pending_scan',
      }),
    ]);
    // A snapshot exposes immutable source IDs/checksum but never object paths.
    expect(JSON.stringify(snapshot)).not.toContain(input.storageKey);
    const genericSnapshot = await fixture.db.rpc('whatsmedi_health_os_snapshot', {
      p_account: account,
      p_actor: freshActor.userId,
      p_person: person,
      p_purpose: 'care_coordination',
    });
    expect(genericSnapshot.error).toBeNull();
    // Compatibility reads serialise document rows, so this catches a leak
    // through the broader Health OS snapshot rather than the Vault snapshot.
    expect(JSON.stringify(genericSnapshot.data)).not.toContain(input.storageKey);
  });

  it('gates extraction on a clean scan, preserves page evidence, and supersedes rather than rewrites raw findings', async () => {
    await expect(
      service.recordExtraction(actor, {
        personId: person,
        commandKey: `vault-pre-scan-${randomUUID()}`,
        documentId: registered.documentId,
        versionId: registered.versionId,
        extractorName: 'synthetic-local-ocr',
        extractorVersion: '1.0',
        status: 'completed',
        subjectMatchStatus: 'possible_mismatch',
        pageCount: 1,
      })
    ).rejects.toBeInstanceOf(HealthVaultError);
    const preScanExtractions = await fixture.sql().query<{ count: number }>(
      'select count(*)::int as count from public.whatsmedi_health_document_extractions where account_id=$1 and person_id=$2',
      [account, person]
    );
    expect(preScanExtractions.rows[0].count).toBe(0);

    await expect(
      service.attestScan(actor, {
        personId: person,
        commandKey: `vault-unapproved-scanner-${randomUUID()}`,
        documentId: registered.documentId,
        versionId: registered.versionId,
        scanStatus: 'clean',
        scannerAuthorityId: 'unapproved-scanner',
        scannerReference: 'synthetic-unapproved-scanner',
      })
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<HealthVaultError>);
    const otherUser = randomUUID();
    await fixture.sql().query(
      "insert into auth.users(id,phone,phone_confirmed_at) values($1,'910000000778',now())",
      [otherUser]
    );
    await fixture.sql().query(
      "insert into profiles(user_id,account_id,account_role) values($1,$2,'admin')",
      [otherUser, account]
    );
    const otherActor = await authorizeAccountAccess(fixture.db, { userId: otherUser });
    await operate(fixture.db, otherActor, randomUUID(), 'consent', {
      personId: person,
      purpose: 'care_coordination',
      channel: 'synthetic_local_fixture',
      evidenceReference: 'synthetic-other-scanner-consent',
    });
    await expect(
      service.attestScan(otherActor, {
        personId: person,
        commandKey: `vault-borrowed-scanner-${randomUUID()}`,
        documentId: registered.documentId,
        versionId: registered.versionId,
        scanStatus: 'clean',
        scannerAuthorityId,
        scannerReference: 'synthetic-borrowed-scanner',
      })
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<HealthVaultError>);
    await service.attestScan(actor, {
      personId: person,
      commandKey: `vault-scan-${randomUUID()}`,
      documentId: registered.documentId,
      versionId: registered.versionId,
      scanStatus: 'clean',
      scannerAuthorityId,
      scannerReference: 'synthetic-scanner-correlation',
    });
    await service.addPage(actor, {
      personId: person,
      commandKey: `vault-page-${randomUUID()}`,
      documentId: registered.documentId,
      versionId: registered.versionId,
      pageNumber: 1,
      pageSha256: sha('b'),
    });
    const extraction = await service.recordExtraction(actor, {
      personId: person,
      commandKey: `vault-extract-${randomUUID()}`,
      documentId: registered.documentId,
      versionId: registered.versionId,
      extractorName: 'synthetic-local-ocr',
      extractorVersion: '1.0',
      status: 'completed',
      subjectMatchStatus: 'possible_mismatch',
      pageCount: 1,
    });
    const finding = await service.recordFinding(actor, {
      personId: person,
      commandKey: `vault-finding-${randomUUID()}`,
      documentId: registered.documentId,
      versionId: registered.versionId,
      extractionId: extraction.extractionId!,
      findingType: 'value',
      label: 'SYNTHETIC haemoglobin',
      valueNumeric: 11.5,
      unit: 'g/dL',
      printedRange: '12.0-16.0',
      flag: 'low',
      sourcePage: 1,
      sourceLocator: { kind: 'text-range', start: 120, end: 154 },
    });
    const malformedLocator = await fixture.db.rpc('whatsmedi_health_vault_apply', {
      p_account: account,
      p_actor: user,
      p_key: `vault-malformed-locator-${randomUUID()}`,
      p_operation: 'record_finding',
      p_payload: {
        personId: person,
        documentId: registered.documentId,
        versionId: registered.versionId,
        extractionId: extraction.extractionId,
        findingType: 'value',
        label: 'SYNTHETIC malformed locator',
        sourcePage: 1,
        sourceLocator: { kind: { nested: 'content-like' } },
      },
      p_payload_sha256: sha('c'),
    });
    expect(malformedLocator.error).toMatchObject({ code: '22023' });
    const correction = await service.correctFinding(actor, {
      personId: person,
      commandKey: `vault-correct-${randomUUID()}`,
      documentId: registered.documentId,
      versionId: registered.versionId,
      extractionId: extraction.extractionId!,
      findingId: finding.findingId!,
      correctedLabel: 'SYNTHETIC haemoglobin',
      correctedValueNumeric: 12.5,
      correctedUnit: 'g/dL',
      correctedPrintedRange: '12.0-16.0',
      correctedFlag: null,
      reason: 'Synthetic review corrected a character-recognition error.',
    });
    const correctionRevision = await service.correctFinding(actor, {
      personId: person,
      commandKey: `vault-recorrect-${randomUUID()}`,
      documentId: registered.documentId,
      versionId: registered.versionId,
      extractionId: extraction.extractionId!,
      findingId: finding.findingId!,
      correctedLabel: 'SYNTHETIC haemoglobin',
      correctedValueNumeric: 12.4,
      correctedUnit: 'g/dL',
      correctedPrintedRange: '12.0-16.0',
      correctedFlag: null,
      reason: 'Synthetic review corrected the first correction.',
    });
    await fixture.reopen();
    const freshActor = await authorizeAccountAccess(fixture.db, { userId: user });
    const snapshot = await service.read(freshActor, person);
    expect(snapshot.extractions).toEqual([
      expect.objectContaining({
        id: extraction.extractionId,
        subjectMatchStatus: 'possible_mismatch',
        status: 'completed',
      }),
    ]);
    expect(snapshot.findings).toEqual([
      expect.objectContaining({
        id: finding.findingId,
        sourcePage: 1,
        sourceLocator: { kind: 'text-range', start: 120, end: 154 },
        superseded: true,
        valueNumeric: 11.5,
      }),
    ]);
    expect(snapshot.corrections).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: correction.correctionId,
          findingId: finding.findingId,
          correctedValueNumeric: 12.5,
        }),
        expect.objectContaining({
          id: correctionRevision.correctionId,
          findingId: finding.findingId,
          correctedValueNumeric: 12.4,
        }),
      ])
    );
    const prepared = await service.prepareForCare(
      freshActor,
      person,
      registered.documentId
    );
    // The service route is deliberately evidence-only: a possible
    // wrong-person filing withholds findings rather than interpreting them.
    expect(prepared).toMatchObject({
      state: 'identity_confirmation_required',
      findings: [],
      safetyBoundary: {
        diagnosis: false,
        medicationChange: false,
      },
    });
    const clinicalFacts = await fixture.sql().query<{ count: number }>(
      `select (
        (select count(*) from public.whatsmedi_health_observations where account_id=$1 and person_id=$2) +
        (select count(*) from public.whatsmedi_health_conditions where account_id=$1 and person_id=$2)
      )::int as count`,
      [account, person]
    );
    // Evidence extraction never becomes a clinical fact or authorised action.
    expect(clinicalFacts.rows[0].count).toBe(0);
  });

  it('fails closed for forged storage provenance, another tenant, and revoked consent without foreign writes', async () => {
    await expect(
      service.register(
        { accountId: account, userId: user, role: 'owner' } as never,
        {
          personId: person,
          commandKey: `vault-forged-actor-${randomUUID()}`,
          documentType: 'report',
          title: 'SYNTHETIC forged actor',
          storageKey: privateKey(),
          sha256: sha('f'),
          mimeType: 'application/pdf',
          byteSize: 32,
        }
      )
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<HealthVaultError>);
    await expect(
      service.register(actor, {
        personId: person,
        commandKey: `vault-forged-url-${randomUUID()}`,
        documentType: 'report',
        title: 'SYNTHETIC forged URL',
        storageKey: 'https://public.invalid/document.pdf',
        sha256: sha('c'),
        mimeType: 'application/pdf',
        byteSize: 32,
      })
    ).rejects.toMatchObject({ code: '22023' } satisfies Partial<HealthVaultError>);

    const foreign = await createAuthorizedPerson('foreign-vault');
    await expect(
      service.register(foreign.actor, {
        personId: person,
        commandKey: `vault-foreign-${randomUUID()}`,
        documentType: 'report',
        title: 'SYNTHETIC foreign request',
        storageKey: privateKey(foreign.account, person),
        sha256: sha('d'),
        mimeType: 'application/pdf',
        byteSize: 64,
      })
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<HealthVaultError>);
    const foreignWrites = await fixture.sql().query<{ count: number }>(
      'select count(*)::int as count from public.whatsmedi_health_document_versions where account_id=$1',
      [foreign.account]
    );
    expect(foreignWrites.rows[0].count).toBe(0);

    await fixture
      .sql()
      .query(
        "update public.whatsmedi_person_authorizations set granted_at=now()-interval '2 minutes', expires_at=now()-interval '1 minute' where account_id=$1 and person_id=$2 and actor_type='provider' and actor_id=$3 and purpose='care_coordination'",
        [foreign.account, foreign.person, foreign.user]
      );
    await expect(
      service.register(foreign.actor, {
        personId: foreign.person,
        commandKey: `vault-expired-${randomUUID()}`,
        documentType: 'report',
        title: 'SYNTHETIC expired consent',
        storageKey: privateKey(foreign.account, foreign.person),
        sha256: sha('e'),
        mimeType: 'application/pdf',
        byteSize: 64,
      })
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<HealthVaultError>);
    const expiredWrites = await fixture.sql().query<{ count: number }>(
      'select count(*)::int as count from public.whatsmedi_health_document_versions where account_id=$1 and person_id=$2',
      [foreign.account, foreign.person]
    );
    expect(expiredWrites.rows[0].count).toBe(0);

    await fixture
      .sql()
      .query(
        "update public.whatsmedi_person_authorizations set status='revoked' where account_id=$1 and person_id=$2 and actor_type='provider' and actor_id=$3 and purpose='care_coordination'",
        [account, person, user]
      );
    await expect(
      service.addPage(actor, {
        personId: person,
        commandKey: `vault-revoked-${randomUUID()}`,
        documentId: registered.documentId,
        versionId: registered.versionId,
        pageNumber: 2,
      })
    ).rejects.toMatchObject({ code: '42501' } satisfies Partial<HealthVaultError>);
    const deniedWrites = await fixture.sql().query<{ count: number }>(
      'select count(*)::int as count from public.whatsmedi_health_document_pages where account_id=$1 and person_id=$2 and page_number=2',
      [account, person]
    );
    expect(deniedWrites.rows[0].count).toBe(0);
  });

  it('denies imaging-style report metadata reads for foreign recipients, expired and revoked authority after restart', async () => {
    const recipient = await createAuthorizedPerson('imaging-recipient');
    const foreign = await createAuthorizedPerson('imaging-foreign');
    const storageKey = privateKey(recipient.account, recipient.person);
    const report = await service.register(recipient.actor, {
      personId: recipient.person,
      commandKey: `imaging-report-${randomUUID()}`,
      documentType: 'diagnostic_document',
      title: 'SYNTHETIC imaging report',
      storageKey,
      sha256: sha('a'),
      mimeType: 'application/pdf',
      byteSize: 1024,
    });
    const before = await service.read(recipient.actor, recipient.person);
    expect(before.documents).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: report.documentId }),
    ]));
    expect(JSON.stringify(before)).not.toContain(storageKey);
    await expect(service.read(foreign.actor, recipient.person)).rejects.toMatchObject({
      code: '42501',
    });
    await fixture.sql().query(
      "update public.whatsmedi_person_authorizations set granted_at=now()-interval '2 minutes', expires_at=now()-interval '1 minute' where account_id=$1 and person_id=$2 and actor_type='provider' and actor_id=$3 and purpose='care_coordination'",
      [recipient.account, recipient.person, recipient.user],
    );
    await expect(service.read(recipient.actor, recipient.person)).rejects.toMatchObject({
      code: '42501',
    });
    await fixture.sql().query(
      "update public.whatsmedi_person_authorizations set expires_at=null,status='revoked' where account_id=$1 and person_id=$2 and actor_type='provider' and actor_id=$3 and purpose='care_coordination'",
      [recipient.account, recipient.person, recipient.user],
    );
    await expect(service.read(recipient.actor, recipient.person)).rejects.toMatchObject({
      code: '42501',
    });
    await fixture.reopen();
    const freshRecipient = await authorizeAccountAccess(fixture.db, { userId: recipient.user });
    const freshService = new HealthVaultService(new SupabaseHealthVaultRepository(fixture.db));
    await expect(freshService.read(freshRecipient, recipient.person)).rejects.toMatchObject({
      code: '42501',
    });
  }, 30000);

  it('keeps provenance tables and RPCs server-only with RLS and append-only enforcement', async () => {
    for (const table of [
      'whatsmedi_health_document_versions',
      'whatsmedi_health_document_pages',
      'whatsmedi_health_document_extractions',
      'whatsmedi_health_document_findings',
      'whatsmedi_health_document_corrections',
      'whatsmedi_health_vault_scanner_authorities',
      'whatsmedi_health_vault_commands',
    ]) {
      const result = await fixture.sql().query<{
        rls: boolean;
        anonSelect: boolean;
        authenticatedInsert: boolean;
      }>(
        `select c.relrowsecurity rls,
          has_table_privilege('anon','public.${table}','select') "anonSelect",
          has_table_privilege('authenticated','public.${table}','insert') "authenticatedInsert"
         from pg_class c where c.oid='public.${table}'::regclass`
      );
      expect(result.rows[0], table).toEqual({
        rls: true,
        anonSelect: false,
        authenticatedInsert: false,
      });
    }
    const permissions = await fixture.sql().query<{
      anon: boolean;
      authenticated: boolean;
      service: boolean;
    }>(
      "select has_function_privilege('anon','public.whatsmedi_health_vault_apply(uuid,uuid,text,text,jsonb,text)','execute') anon, has_function_privilege('authenticated','public.whatsmedi_health_vault_apply(uuid,uuid,text,text,jsonb,text)','execute') authenticated, has_function_privilege('service_role','public.whatsmedi_health_vault_apply(uuid,uuid,text,text,jsonb,text)','execute') service"
    );
    expect(permissions.rows[0]).toEqual({
      anon: false,
      authenticated: false,
      service: true,
    });
    const storagePolicy = await fixture.sql().query<{
      permissive: string;
      roles: string[];
      cmd: string;
      qual: string;
      with_check: string;
    }>(
      "select permissive,roles,cmd,qual,with_check from pg_policies where schemaname='storage' and tablename='objects' and policyname='whatsmedi_health_vault_deny_client_access'"
    );
    expect(storagePolicy.rows).toEqual([
      expect.objectContaining({
        permissive: 'RESTRICTIVE',
        roles: expect.arrayContaining(['anon', 'authenticated']),
        cmd: 'ALL',
      }),
    ]);
    expect(storagePolicy.rows[0].qual).toContain('whatsmedi-health-vault-private');
    expect(storagePolicy.rows[0].with_check).toContain('whatsmedi-health-vault-private');
    await fixture.sql().exec(`
      insert into storage.objects(bucket_id,name)
      values('whatsmedi-health-vault-private','synthetic-root-only-object');
      create policy synthetic_broad_authenticated_storage on storage.objects
      for all to authenticated using (true) with check (true);
      grant usage on schema storage to authenticated;
      grant select,insert on storage.objects to authenticated;
      set role authenticated;
    `);
    const clientRead = await fixture.sql().query<{ count: number }>(
      "select count(*)::int as count from storage.objects where bucket_id='whatsmedi-health-vault-private'"
    );
    expect(clientRead.rows[0].count).toBe(0);
    await expect(
      fixture.sql().query(
        "insert into storage.objects(bucket_id,name) values('whatsmedi-health-vault-private','synthetic-forbidden-object')"
      )
    ).rejects.toThrow();
    await fixture.sql().exec('reset role');
    await fixture.sql().exec('set role authenticated');
    await expect(
      fixture
        .sql()
        .query("select public.whatsmedi_health_vault_apply(gen_random_uuid(),gen_random_uuid(),'forbidden-key','register','{}'::jsonb,repeat('a',64))")
    ).rejects.toThrow();
    await fixture.sql().exec('reset role');

    await expect(
      fixture.sql().query(
        'delete from public.whatsmedi_health_document_findings where account_id=$1',
        [account]
      )
    ).rejects.toThrow(/append-only/i);
    const audit = await fixture.sql().query<{ action: string; metadata: Record<string, unknown> }>(
      "select action,metadata from public.whatsmedi_ai_audit where account_id=$1 and action like 'health_vault.%' order by created_at",
      [account]
    );
    expect(audit.rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ action: 'health_vault.register' }),
        expect.objectContaining({ action: 'health_vault.record_finding' }),
        expect.objectContaining({ action: 'health_vault.correct_finding' }),
      ])
    );
    expect(JSON.stringify(audit.rows)).not.toContain('health-vault/');
    const commands = await fixture.sql().query<{
      payload_sha256: string;
      result: Record<string, unknown>;
    }>(
      'select payload_sha256,result from public.whatsmedi_health_vault_commands where account_id=$1 order by created_at',
      [account]
    );
    expect(commands.rows.length).toBeGreaterThan(0);
    expect(JSON.stringify(commands.rows)).not.toMatch(
      /SYNTHETIC haemoglobin|health-vault\/|12\.4|12\.5/
    );
  });
});
