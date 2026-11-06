import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import type { PersonId } from '../identity/types'
import { authorizeAccountAccess } from '../operations/account-authorization'
import { operate } from '../operations/service'
import { createOperationalDatabase } from '../operations/testing/database'
import { HealthVaultError, HealthVaultService } from './document-vault'
import { HealthVaultProcessingAuthorityService } from './document-processing-authority'
import { SupabaseHealthVaultRepository } from './supabase-document-vault-repository'
import { SupabaseHealthVaultProcessingRepository } from './supabase-document-processing-repository'

const sha = (character: string) => character.repeat(64)

describe('Health Vault durable scanner and extractor authority (local PostgreSQL)', () => {
  let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>
  let account: string
  let user: string
  let person: PersonId
  let actor: Awaited<ReturnType<typeof authorizeAccountAccess>>
  let vault: HealthVaultService
  let processing: HealthVaultProcessingAuthorityService
  const scannerAuthorityId = 'synthetic-scan-authority'
  const extractorAuthorityId = 'synthetic-extract-authority'

  async function createAuthorizedActor(label: string) {
    const nextAccount = randomUUID()
    const nextUser = randomUUID()
    await fixture.sql().query(
      "insert into auth.users(id,phone,phone_confirmed_at) values($1,$2,now())",
      [nextUser, `910000${Math.floor(Math.random() * 1000000).toString().padStart(6, '0')}`],
    )
    await fixture.sql().query('insert into accounts(id,owner_user_id) values($1,$2)', [
      nextAccount,
      nextUser,
    ])
    await fixture.sql().query(
      "insert into profiles(user_id,account_id,account_role) values($1,$2,'owner')",
      [nextUser, nextAccount],
    )
    const nextActor = await authorizeAccountAccess(fixture.db, { userId: nextUser })
    await operate(fixture.db, nextActor, randomUUID(), 'provision', {
      displayName: `SYNTHETIC ${label} provider`,
      organisationName: `SYNTHETIC ${label} organisation`,
      clinicName: `SYNTHETIC ${label} clinic`,
    })
    const entry = await operate(fixture.db, nextActor, randomUUID(), 'entry', {
      name: `SYNTHETIC ${label} person`,
      phone: `911${Math.floor(Math.random() * 1000000000).toString().padStart(9, '0')}`,
    })
    const nextPerson = entry.personId as PersonId
    await operate(fixture.db, nextActor, randomUUID(), 'consent', {
      personId: nextPerson,
      purpose: 'care_coordination',
      channel: 'synthetic_local_fixture',
      evidenceReference: `synthetic-${label}`,
    })
    return { account: nextAccount, user: nextUser, person: nextPerson, actor: nextActor }
  }

  async function registerDocument(title: string) {
    return vault.register(actor, {
      personId: person,
      commandKey: `processing-register-${randomUUID()}`,
      documentType: 'report',
      title,
      storageKey: `health-vault/${account}/${person}/${randomUUID()}`,
      sha256: sha('a'),
      mimeType: 'application/pdf',
      byteSize: 1024,
      documentDate: '2026-11-05',
    })
  }

  async function safeDocument(title: string) {
    const registered = await registerDocument(title)
    const base = {
      documentId: registered.documentId,
      versionId: registered.versionId,
      scannerAuthorityId,
    }
    const quarantined = await processing.quarantineScan(actor, {
      commandKey: `processing-quarantine-${randomUUID()}`,
      ...base,
      adapterName: 'synthetic_scanner',
      adapterVersion: '1.0',
    })
    await processing.startScan(actor, {
      commandKey: `processing-start-${randomUUID()}`,
      ...base,
    })
    const callbackId = `callback-${randomUUID()}`
    const callback = await processing.completeScan(actor, {
      commandKey: `processing-safe-${randomUUID()}`,
      ...base,
      scanExecutionId: String(quarantined.scanExecutionId),
      callbackId,
      outcome: 'SAFE',
      reasonCode: 'synthetic_clean',
    })
    return { registered, base, scanExecutionId: String(quarantined.scanExecutionId), callbackId, callback }
  }

  beforeAll(async () => {
    fixture = await createOperationalDatabase()
    for (const migration of [
      'supabase/migrations/20261103112247_health_os_reconciliation.sql',
      'supabase/migrations/20261105003000_health_vault_document_provenance.sql',
      'supabase/migrations/20261105071000_health_vault_processing_authority.sql',
    ]) {
      await fixture.sql().exec(await readFile(migration, 'utf8'))
    }
    ;({ account, user, person, actor } = await createAuthorizedActor('processing'))
    const reviewer = randomUUID()
    await fixture.sql().query(
      "insert into auth.users(id,phone,phone_confirmed_at) values($1,'910000007001',now())",
      [reviewer],
    )
    await fixture.sql().query(
      "insert into profiles(user_id,account_id,account_role) values($1,$2,'admin')",
      [reviewer, account],
    )
    await fixture.sql().query(
      `insert into public.whatsmedi_health_vault_scanner_authorities(
        authority_id,account_id,attestor_user_id,approved_by
      ) values($1,$2,$3,$4)`,
      [scannerAuthorityId, account, user, reviewer],
    )
    await fixture.sql().query(
      `insert into public.whatsmedi_health_vault_extractor_authorities(
        authority_id,account_id,executor_user_id,approved_by
      ) values($1,$2,$3,$4)`,
      [extractorAuthorityId, account, user, reviewer],
    )
    vault = new HealthVaultService(new SupabaseHealthVaultRepository(fixture.db))
    processing = new HealthVaultProcessingAuthorityService(
      new SupabaseHealthVaultProcessingRepository(fixture.db),
    )
  }, 30_000)

  afterAll(async () => {
    if (fixture) await fixture.close()
  })

  it('persists the exact UPLOADED → QUARANTINED → SCANNING → SAFE lifecycle and one cited extraction across restart/replay', async () => {
    const safe = await safeDocument('SYNTHETIC durable scan')
    expect(safe.callback).toMatchObject({ state: 'SAFE', replayed: false })
    expect(
      await processing.completeScan(actor, {
        commandKey: `processing-safe-redelivery-${randomUUID()}`,
        ...safe.base,
        scanExecutionId: safe.scanExecutionId,
        callbackId: safe.callbackId,
        outcome: 'SAFE',
        reasonCode: 'synthetic_clean',
      }),
    ).toMatchObject({ scanExecutionId: safe.scanExecutionId, state: 'SAFE', replayed: true })
    await vault.addPage(actor, {
      personId: person,
      commandKey: `processing-page-${randomUUID()}`,
      documentId: safe.registered.documentId,
      versionId: safe.registered.versionId,
      pageNumber: 1,
      pageSha256: sha('b'),
    })
    const extraction = await vault.recordExtraction(actor, {
      personId: person,
      commandKey: `processing-extraction-${randomUUID()}`,
      documentId: safe.registered.documentId,
      versionId: safe.registered.versionId,
      extractorName: 'synthetic-extractor',
      extractorVersion: '1.0',
      status: 'completed',
      subjectMatchStatus: 'matched',
      pageCount: 1,
    })
    if (!extraction.extractionId) throw new Error('Synthetic extraction ID missing')
    const begun = await processing.beginExtraction(actor, {
      commandKey: `processing-begin-${randomUUID()}`,
      documentId: safe.registered.documentId,
      versionId: safe.registered.versionId,
      extractorAuthorityId,
      extractorName: 'synthetic_extractor',
      extractorVersion: '1.0',
    })
    await processing.startExtraction(actor, {
      commandKey: `processing-start-extraction-${randomUUID()}`,
      documentId: safe.registered.documentId,
      versionId: safe.registered.versionId,
      executionId: String(begun.executionId),
      extractorAuthorityId,
    })
    const completeInput = {
      commandKey: `processing-complete-${randomUUID()}`,
      documentId: safe.registered.documentId,
      versionId: safe.registered.versionId,
      executionId: String(begun.executionId),
      extractorAuthorityId,
      extractionId: extraction.extractionId,
      outputSha256: sha('c'),
      citationSha256: sha('d'),
      citations: [{ pageNumber: 1, sourceLocator: { kind: 'text-range', start: 0, end: 1 } }],
    }
    const completed = await processing.completeExtraction(actor, completeInput)
    expect(completed).toMatchObject({ state: 'COMPLETED', replayed: false })
    expect(await processing.completeExtraction(actor, completeInput)).toMatchObject({
      executionId: begun.executionId,
      state: 'COMPLETED',
      replayed: true,
    })
    const evidence = await processing.requireEvidenceForExtraction(actor, {
      documentId: safe.registered.documentId,
      versionId: safe.registered.versionId,
      extractionId: extraction.extractionId,
    })
    expect(evidence).toMatchObject({
      scanExecutionId: safe.scanExecutionId,
      extractionExecutionId: begun.executionId,
      extractionId: extraction.extractionId,
      citations: [{ pageNumber: 1, sourceLocator: { kind: 'text-range' } }],
    })
    await fixture.reopen()
    const restartedActor = await authorizeAccountAccess(fixture.db, { userId: user })
    const restarted = await new HealthVaultProcessingAuthorityService(
      new SupabaseHealthVaultProcessingRepository(fixture.db),
    ).read(restartedActor, safe.registered.documentId, safe.registered.versionId)
    expect(restarted.scan).toMatchObject({ id: safe.scanExecutionId, state: 'SAFE' })
    expect(restarted.extractions).toContainEqual(
      expect.objectContaining({ id: begun.executionId, state: 'COMPLETED', extractionId: extraction.extractionId }),
    )
  })

  it('denies extraction before SAFE, rejects terminal rejected scans, and keeps foreign tenants without effects', async () => {
    const unsafe = await registerDocument('SYNTHETIC unsafe scan')
    await expect(
      processing.quarantineScan(actor, {
        commandKey: `processing-wrong-version-${randomUUID()}`,
        documentId: unsafe.documentId,
        versionId: randomUUID(),
        scannerAuthorityId,
        adapterName: 'synthetic_scanner',
        adapterVersion: '1.0',
      }),
    ).rejects.toBeInstanceOf(HealthVaultError)
    await expect(
      processing.beginExtraction(actor, {
        commandKey: `processing-before-safe-${randomUUID()}`,
        documentId: unsafe.documentId,
        versionId: unsafe.versionId,
        extractorAuthorityId,
        extractorName: 'synthetic_extractor',
        extractorVersion: '1.0',
      }),
    ).rejects.toBeInstanceOf(HealthVaultError)
    const quarantined = await processing.quarantineScan(actor, {
      commandKey: `processing-reject-quarantine-${randomUUID()}`,
      documentId: unsafe.documentId,
      versionId: unsafe.versionId,
      scannerAuthorityId,
      adapterName: 'synthetic_scanner',
      adapterVersion: '1.0',
    })
    await processing.startScan(actor, {
      commandKey: `processing-reject-start-${randomUUID()}`,
      documentId: unsafe.documentId,
      versionId: unsafe.versionId,
      scannerAuthorityId,
    })
    await processing.completeScan(actor, {
      commandKey: `processing-rejected-${randomUUID()}`,
      documentId: unsafe.documentId,
      versionId: unsafe.versionId,
      scanExecutionId: String(quarantined.scanExecutionId),
      scannerAuthorityId,
      callbackId: `callback-${randomUUID()}`,
      outcome: 'REJECTED',
      reasonCode: 'synthetic_rejected',
    })
    await expect(
      processing.beginExtraction(actor, {
        commandKey: `processing-after-reject-${randomUUID()}`,
        documentId: unsafe.documentId,
        versionId: unsafe.versionId,
        extractorAuthorityId,
        extractorName: 'synthetic_extractor',
        extractorVersion: '1.0',
      }),
    ).rejects.toBeInstanceOf(HealthVaultError)

    const foreign = await createAuthorizedActor('processing-foreign')
    await expect(
      processing.read(foreign.actor, unsafe.documentId, unsafe.versionId),
    ).rejects.toBeInstanceOf(HealthVaultError)
    const foreignEffects = await fixture.sql().query<{ count: number }>(
      'select count(*)::int count from public.whatsmedi_health_vault_scan_executions where account_id=$1',
      [foreign.account],
    )
    expect(foreignEffects.rows).toEqual([{ count: 0 }])
  })

  it('rejects a delayed callback after document review withdrawal and protects all processing RPCs from browser roles', async () => {
    const delayed = await registerDocument('SYNTHETIC withdrawn report')
    const quarantined = await processing.quarantineScan(actor, {
      commandKey: `processing-withdraw-quarantine-${randomUUID()}`,
      documentId: delayed.documentId,
      versionId: delayed.versionId,
      scannerAuthorityId,
      adapterName: 'synthetic_scanner',
      adapterVersion: '1.0',
    })
    await processing.startScan(actor, {
      commandKey: `processing-withdraw-start-${randomUUID()}`,
      documentId: delayed.documentId,
      versionId: delayed.versionId,
      scannerAuthorityId,
    })
    await fixture.sql().query(
      "update public.whatsmedi_health_documents set verification_status='rejected' where id=$1",
      [delayed.documentId],
    )
    await expect(
      processing.completeScan(actor, {
        commandKey: `processing-withdraw-callback-${randomUUID()}`,
        documentId: delayed.documentId,
        versionId: delayed.versionId,
        scanExecutionId: String(quarantined.scanExecutionId),
        scannerAuthorityId,
        callbackId: `callback-${randomUUID()}`,
        outcome: 'SAFE',
        reasonCode: 'synthetic_clean',
      }),
    ).rejects.toBeInstanceOf(HealthVaultError)
    const consentRevoked = await registerDocument('SYNTHETIC revoked consent report')
    await fixture.sql().query(
      `update public.whatsmedi_person_authorizations set status='revoked'
       where account_id=$1 and person_id=$2 and actor_type='provider' and actor_id=$3::text
         and purpose='care_coordination'`,
      [account, person, user],
    )
    await expect(
      processing.quarantineScan(actor, {
        commandKey: `processing-revoked-consent-${randomUUID()}`,
        documentId: consentRevoked.documentId,
        versionId: consentRevoked.versionId,
        scannerAuthorityId,
        adapterName: 'synthetic_scanner',
        adapterVersion: '1.0',
      }),
    ).rejects.toBeInstanceOf(HealthVaultError)
    const privileges = await fixture.sql().query<{ anon: boolean; authenticated: boolean; service: boolean }>(
      `select
        has_function_privilege('anon','public.whatsmedi_health_vault_processing_apply(uuid,uuid,text,text,jsonb,text)','execute') anon,
        has_function_privilege('authenticated','public.whatsmedi_health_vault_processing_snapshot(uuid,uuid,uuid,uuid)','execute') authenticated,
        has_function_privilege('service_role','public.whatsmedi_health_vault_processing_apply(uuid,uuid,text,text,jsonb,text)','execute') service`,
    )
    expect(privileges.rows).toEqual([{ anon: false, authenticated: false, service: true }])
  })
})
