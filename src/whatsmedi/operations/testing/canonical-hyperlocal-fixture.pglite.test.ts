import { describe, expect, it } from 'vitest'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createOperationalDatabase } from './database'
import { CanonicalHyperlocalRepository, type SqlExecutor } from '../../health-os/canonical-hyperlocal-repository'
import { pgliteSqlExecutor } from './pglite-sql-executor'
import { DomainOutboxWorker } from '../../health-os/domain-outbox-worker'

describe('canonical hyperlocal PGlite fixture', () => {
  it('loads the real migrations and creates the service-area table', async () => {
    const fixture = await createOperationalDatabase()
    const pg = fixture.sql()
    for (const file of ['20261003120000_whatsmedi_gate5_supply.sql', '20261105120000_healthmap_canonical_persistence.sql', '20261105123000_whatsmedi_domain_outbox.sql', '20261105124000_healthmap_rematch_worker.sql', '20261105125000_healthmap_gate5_linkage.sql']) {
      await pg.exec(await readFile(join(process.cwd(), 'supabase/migrations', file), 'utf8'))
    }
    await pg.exec(`
      insert into auth.users(id,phone,phone_confirmed_at) values ('00000000-0000-4000-8000-000000000001','+910000000001',now());
      insert into accounts(id) values ('00000000-0000-4000-8000-000000000002');
      insert into public.whatsmedi_persons(id,display_name) values ('00000000-0000-4000-8000-000000000003','Synthetic Lab A');
      insert into public.whatsmedi_person_accounts(account_id,person_id) values ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003');
      insert into public.whatsmedi_providers(id,account_id,person_id,user_id,verified_phone,mobile_verified_at,professional_verification,active,participation_status,participation_reference,verification_reference,verification_actor,verification_expires_at)
      values ('00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000001','+910000000001',now(),'verified',true,'active','synthetic-participation','synthetic-verification','00000000-0000-4000-8000-000000000001',now()+interval '1 year');
      insert into public.whatsmedi_organisations(id,account_id,name) values ('00000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000002','Synthetic Lab Organisation');
      insert into public.whatsmedi_clinics(id,account_id,organisation_id,name) values ('00000000-0000-4000-8000-000000000006','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000005','Synthetic Lab Clinic');
      insert into public.whatsmedi_provider_clinics(account_id,provider_id,clinic_id,role) values ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000006','owner');
      insert into public.whatsmedi_services(id,account_id,provider_id,clinic_id,name,active,capability_code,delivery_mode,location_code,duration_minutes) values ('00000000-0000-4000-8000-000000000007','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000006','HbA1c home collection',true,'hba1c_home_collection','remote','GREATER_NOIDA_WEST',30);
      insert into public.whatsmedi_provider_service_areas(id,account_id,provider_id,service_category,service_code,coverage_mode,origin_location_ref,radius_km,active,source,provenance_ref,created_by) values ('00000000-0000-4000-8000-000000000008','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000004','DIAGNOSTICS','hba1c_home_collection','RADIUS','GREATER_NOIDA_WEST',4,true,'synthetic-local','fixture','00000000-0000-4000-8000-000000000001');
      insert into accounts(id) values ('00000000-0000-4000-8000-000000000020');
    `)
    const fixtureRows = await pg.query<{ radius_km: number; active: boolean }>(`select radius_km,active from public.whatsmedi_provider_service_areas where id='00000000-0000-4000-8000-000000000008'`)
    expect(fixtureRows.rows).toEqual([{ radius_km: '4.00', active: true }])
    const tables = await pg.query<{ relname: string }>(`select relname from pg_class where relname in ('whatsmedi_provider_service_areas','whatsmedi_domain_outbox') order by relname`)
    expect(tables.rows.map((row) => row.relname)).toEqual(['whatsmedi_domain_outbox', 'whatsmedi_provider_service_areas'])
    const repo = new CanonicalHyperlocalRepository(pgliteSqlExecutor(pg))
    const read = await repo.getServiceCoverage('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000008')
    expect(read).toMatchObject({ providerId: '00000000-0000-4000-8000-000000000004', coverageMode: 'RADIUS', radiusKm: '4.00', active: true, version: 1 })
    expect(await pg.query('select count(*)::int as count from public.whatsmedi_domain_outbox')).toMatchObject({ rows: [{ count: 0 }] })
    const freshRepo = new CanonicalHyperlocalRepository(pgliteSqlExecutor(pg))
    const baseExecutor = pgliteSqlExecutor(pg)
    expect(await freshRepo.getServiceCoverage('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000008')).toMatchObject({ providerId: '00000000-0000-4000-8000-000000000004', radiusKm: '4.00', active: true, version: 1 })
    await freshRepo.createIntent({ id: '00000000-0000-4000-8000-000000000010', accountId: '00000000-0000-4000-8000-000000000002', requesterId: '00000000-0000-4000-8000-000000000001', careRecipientId: '00000000-0000-4000-8000-000000000003', serviceCategory: 'DIAGNOSTICS', journeyStatus: 'UNSERVED', serviceGeographyRef: 'GREATER_NOIDA_WEST', consentRef: 'synthetic-consent', purpose: 'CARE_DISCOVERY', idempotencyKey: 'intent-a', version: 1, distanceKm: 5 })
    await freshRepo.createIntent({ id: '00000000-0000-4000-8000-000000000011', accountId: '00000000-0000-4000-8000-000000000002', requesterId: '00000000-0000-4000-8000-000000000001', careRecipientId: '00000000-0000-4000-8000-000000000003', serviceCategory: 'PHYSIOTHERAPY', journeyStatus: 'UNSERVED', serviceGeographyRef: 'GREATER_NOIDA_WEST', consentRef: 'synthetic-consent', purpose: 'CARE_DISCOVERY', idempotencyKey: 'intent-b', version: 1, distanceKm: 5 })
    await freshRepo.createIntent({ id: '00000000-0000-4000-8000-000000000012', accountId: '00000000-0000-4000-8000-000000000002', requesterId: '00000000-0000-4000-8000-000000000001', careRecipientId: '00000000-0000-4000-8000-000000000003', serviceCategory: 'DIAGNOSTICS', journeyStatus: 'UNSERVED', serviceGeographyRef: 'GREATER_NOIDA_WEST', consentRef: 'synthetic-consent', purpose: 'CARE_DISCOVERY', idempotencyKey: 'intent-c', version: 1, distanceKm: 7 })
    await freshRepo.createIntent({ id: '00000000-0000-4000-8000-000000000013', accountId: '00000000-0000-4000-8000-000000000020', requesterId: '00000000-0000-4000-8000-000000000001', careRecipientId: '00000000-0000-4000-8000-000000000003', serviceCategory: 'DIAGNOSTICS', journeyStatus: 'UNSERVED', serviceGeographyRef: 'GREATER_NOIDA_WEST', consentRef: 'synthetic-consent', purpose: 'CARE_DISCOVERY', idempotencyKey: 'tenant-b-intent', version: 1, distanceKm: 5 })
    const changed = await freshRepo.updateRadiusWithEvent('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000008', '00000000-0000-4000-8000-000000000004', 6, 'fixture-radius-change-1')
    expect(changed).toMatchObject({ radiusKm: '6.00', version: 2 })
    const outbox = await pg.query<{ event_type: string; idempotency_key: string; status: string }>(`select event_type,idempotency_key,status from public.whatsmedi_domain_outbox`)
    expect(outbox.rows).toEqual([{ event_type: 'provider_service_area_changed', idempotency_key: 'fixture-radius-change-1', status: 'PENDING' }])
    const replay = await freshRepo.updateRadiusWithEvent('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000008', '00000000-0000-4000-8000-000000000004', 6, 'fixture-radius-change-1')
    expect(replay).toMatchObject({ radiusKm: '6.00', version: 2 })
    const worker = new DomainOutboxWorker(pgliteSqlExecutor(pg), 'fixture-worker-1')
    expect(await worker.processNext()).toBe('processed')
    expect(await pg.query(`select journey_status,rematch_reason from public.whatsmedi_healthcare_intents where id='00000000-0000-4000-8000-000000000010'`)).toMatchObject({ rows: [{ journey_status: 'MATCHED', rematch_reason: 'SERVICEABLE_AFTER_COVERAGE_CHANGE' }] })
    expect(await pg.query(`select journey_status from public.whatsmedi_healthcare_intents where id='00000000-0000-4000-8000-000000000013'`)).toMatchObject({ rows: [{ journey_status: 'UNSERVED' }] })
    const eventPayload = await pg.query<{ payload_json: string }>(`select payload_json::text from public.whatsmedi_domain_outbox where idempotency_key='fixture-radius-change-1'`)
    expect(eventPayload.rows[0].payload_json).not.toMatch(/patient|phone|whatsapp|address|clinical/i)
    expect(await pg.query(`select id,journey_status from public.whatsmedi_healthcare_intents where id in ('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000012') order by id`)).toMatchObject({ rows: [{ id: '00000000-0000-4000-8000-000000000011', journey_status: 'UNSERVED' }, { id: '00000000-0000-4000-8000-000000000012', journey_status: 'UNSERVED' }] })
    await pg.query(`insert into public.whatsmedi_domain_outbox (tenant_id,aggregate_type,aggregate_id,event_type,idempotency_key,payload_json,status,lease_owner,lease_expires_at) values ('00000000-0000-4000-8000-000000000002','PROVIDER_SERVICE_AREA','00000000-0000-4000-8000-000000000008','provider_service_area_changed','lease-test','{}'::jsonb,'PROCESSING','worker-A',now()-interval '1 minute')`)
    const workerB = new DomainOutboxWorker(pgliteSqlExecutor(pg), 'worker-B')
    expect(await workerB.processNext()).toBe('processed')
    expect(await pg.query(`select status,lease_owner,attempt_count from public.whatsmedi_domain_outbox where idempotency_key='lease-test'`)).toMatchObject({ rows: [{ status: 'COMPLETED', lease_owner: 'worker-B', attempt_count: 1 }] })
    await pg.query(`insert into public.whatsmedi_domain_outbox (tenant_id,aggregate_type,aggregate_id,event_type,idempotency_key,payload_json) values ('00000000-0000-4000-8000-000000000002','PROVIDER_SERVICE_AREA','00000000-0000-4000-8000-000000000008','provider_service_area_changed','race-test','{}'::jsonb)`)
    const raceA = new DomainOutboxWorker(pgliteSqlExecutor(pg), 'race-A')
    const raceB = new DomainOutboxWorker(pgliteSqlExecutor(pg), 'race-B')
    const raceResults = await Promise.all([raceA.processNext(), raceB.processNext()])
    expect(raceResults.filter((result) => result === 'processed')).toHaveLength(1)
    expect(raceResults.filter((result) => result === 'none')).toHaveLength(1)
    expect(await pg.query(`select status,attempt_count from public.whatsmedi_domain_outbox where idempotency_key='race-test'`)).toMatchObject({ rows: [{ status: 'COMPLETED', attempt_count: 1 }] })
    await pg.query(`insert into public.whatsmedi_domain_outbox (tenant_id,aggregate_type,aggregate_id,event_type,idempotency_key,payload_json) values ('00000000-0000-4000-8000-000000000002','PROVIDER_SERVICE_AREA','00000000-0000-4000-8000-000000000008','provider_service_area_changed','query-failure-test','{}'::jsonb)`)
    const failingQueryExecutor: SqlExecutor = {
      query: baseExecutor.query,
      transaction: async (fn) => baseExecutor.transaction!(async (tx) => fn({
        query: async <T = Record<string, unknown>>(sql: string, params?: readonly unknown[]) => {
          if (/from public\.whatsmedi_healthcare_intents/i.test(sql)) throw new Error('INJECTED_INTENT_QUERY_FAILURE')
          return tx.query<T>(sql, params)
        },
      })),
    }
    const failingWorker = new DomainOutboxWorker(failingQueryExecutor, 'query-failure-worker')
    await expect(failingWorker.processNext()).rejects.toThrow('INJECTED_INTENT_QUERY_FAILURE')
    expect(await pg.query(`select status,attempt_count,last_error from public.whatsmedi_domain_outbox where idempotency_key='query-failure-test'`)).toMatchObject({ rows: [{ status: 'FAILED', attempt_count: 1, last_error: 'INJECTED_INTENT_QUERY_FAILURE' }] })
    expect(await new DomainOutboxWorker(pgliteSqlExecutor(pg), 'retry-worker').processNext()).toBe('processed')
    await pg.query(`insert into public.whatsmedi_domain_outbox (tenant_id,aggregate_type,aggregate_id,event_type,idempotency_key,payload_json,status,lease_owner,lease_expires_at) values ('00000000-0000-4000-8000-000000000002','PROVIDER_SERVICE_AREA','00000000-0000-4000-8000-000000000008','provider_service_area_changed','crash-recovery-test','{"providerId":"00000000-0000-4000-8000-000000000004","newRadiusKm":6}'::jsonb,'PROCESSING','crashed-worker',now()-interval '1 minute')`)
    const crashWorker = new DomainOutboxWorker(pgliteSqlExecutor(pg), 'fresh-worker')
    expect(await crashWorker.processNext()).toBe('processed')
    expect(await pg.query(`select journey_status,rematch_reason from public.whatsmedi_healthcare_intents where id='00000000-0000-4000-8000-000000000010'`)).toMatchObject({ rows: [{ journey_status: 'MATCHED', rematch_reason: 'SERVICEABLE_AFTER_COVERAGE_CHANGE' }] })
    expect(await pg.query(`select status from public.whatsmedi_domain_outbox where idempotency_key='crash-recovery-test'`)).toMatchObject({ rows: [{ status: 'COMPLETED' }] })
    await pg.query(`insert into public.whatsmedi_domain_outbox (tenant_id,aggregate_type,aggregate_id,event_type,idempotency_key,payload_json) values ('00000000-0000-4000-8000-000000000002','PROVIDER_SERVICE_AREA','00000000-0000-4000-8000-000000000008','provider_service_area_changed','consent-revoked-test','{}'::jsonb)`)
    await pg.query(`update public.whatsmedi_healthcare_intents set journey_status='UNSERVED',consent_status='REVOKED',rematch_event_id=null where id='00000000-0000-4000-8000-000000000010'`)
    expect(await new DomainOutboxWorker(pgliteSqlExecutor(pg), 'consent-worker').processNext()).toBe('processed')
    expect(await pg.query(`select journey_status from public.whatsmedi_healthcare_intents where id='00000000-0000-4000-8000-000000000010'`)).toMatchObject({ rows: [{ journey_status: 'UNSERVED' }] })
    await pg.query(`update public.whatsmedi_healthcare_intents set consent_status='ACTIVE' where id='00000000-0000-4000-8000-000000000010'`)
    await pg.query(`update public.whatsmedi_provider_service_areas set active=false where id='00000000-0000-4000-8000-000000000008'`)
    await pg.query(`insert into public.whatsmedi_domain_outbox (tenant_id,aggregate_type,aggregate_id,event_type,idempotency_key,payload_json) values ('00000000-0000-4000-8000-000000000002','PROVIDER_SERVICE_AREA','00000000-0000-4000-8000-000000000008','provider_service_area_changed','provider-inactive-test','{}'::jsonb)`)
    expect(await new DomainOutboxWorker(pgliteSqlExecutor(pg), 'inactive-worker').processNext()).toBe('processed')
    expect(await pg.query(`select journey_status from public.whatsmedi_healthcare_intents where id='00000000-0000-4000-8000-000000000010'`)).toMatchObject({ rows: [{ journey_status: 'UNSERVED' }] })
    await pg.query(`insert into public.whatsmedi_provider_service_areas(id,account_id,provider_id,service_category,service_code,coverage_mode,origin_location_ref,radius_km,active,source,provenance_ref,created_by) values ('00000000-0000-4000-8000-000000000009','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000004','DIAGNOSTICS','hba1c_home_collection','RADIUS','GREATER_NOIDA_WEST',4,true,'synthetic-local','fixture','00000000-0000-4000-8000-000000000001')`)
    const failingExecutor: SqlExecutor = {
      query: baseExecutor.query,
      transaction: async (fn) => baseExecutor.transaction!(async (tx) => fn({
        query: async <T = Record<string, unknown>>(sql: string, params?: readonly unknown[]) => {
          if (/insert\s+into\s+public\.whatsmedi_domain_outbox/i.test(sql)) throw new Error('INJECTED_DOMAIN_OUTBOX_FAILURE')
          return tx.query<T>(sql, params)
        },
      })),
    }
    const failingRepo = new CanonicalHyperlocalRepository(failingExecutor)
    await expect(failingRepo.updateRadiusWithEvent('00000000-0000-4000-8000-000000000002', '00000000-0000-4000-8000-000000000009', '00000000-0000-4000-8000-000000000004', 6, 'fixture-radius-failure')).rejects.toThrow('INJECTED_DOMAIN_OUTBOX_FAILURE')
    const rolledBack = await pg.query<{ radius_km: string; version: number }>(`select radius_km,version from public.whatsmedi_provider_service_areas where id='00000000-0000-4000-8000-000000000009'`)
    expect(rolledBack.rows).toEqual([{ radius_km: '4.00', version: 1 }])
    expect(repo).toBeDefined()
    await fixture.close()
  }, 20000)
})
