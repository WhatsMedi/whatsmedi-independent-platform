import type { SqlExecutor } from './canonical-hyperlocal-repository'

export class DomainOutboxWorker {
  constructor(private readonly db: SqlExecutor, private readonly workerId: string) {}

  async reclaimExpired(): Promise<number> {
    const result = await this.db.query<{ count: number }>(`with reclaimed as (update public.whatsmedi_domain_outbox set status='PENDING',lease_owner=null,lease_expires_at=null,available_at=now(),updated_at=now() where status='PROCESSING' and lease_expires_at<now() returning id) select count(*)::int as count from reclaimed`)
    return result.rows[0]?.count ?? 0
  }

  async processNext(): Promise<'processed' | 'none' | 'ignored'> {
    if (!this.db.transaction) throw new Error('Transaction support required')
    let claimedEventId: string | null = null
    return this.db.transaction(async (tx) => {
      const claimed = await tx.query<{ id: string; tenant_id: string; aggregate_id: string; event_type: string }>(`update public.whatsmedi_domain_outbox set status='PROCESSING', lease_owner=$1, lease_expires_at=now()+interval '5 minutes', attempt_count=attempt_count+1, updated_at=now() where id=(select id from public.whatsmedi_domain_outbox where (status in ('PENDING','FAILED') or (status='PROCESSING' and lease_expires_at<now())) and available_at<=now() order by created_at for update skip locked limit 1) returning id,tenant_id,aggregate_id,event_type`, [this.workerId])
      const event = claimed.rows[0]
      if (!event) return 'none'
      claimedEventId = event.id
      if (event.event_type !== 'provider_service_area_changed') {
        await tx.query(`update public.whatsmedi_domain_outbox set status='COMPLETED',processed_at=now(),updated_at=now() where id=$1`, [event.id])
        return 'ignored'
      }
      const coverage = await tx.query<{ provider_id: string; service_code: string; service_category: string; origin_location_ref: string | null; active: boolean; service_id: string | null }>(`select a.provider_id,a.service_code,a.service_category,a.origin_location_ref,a.active,s.id as service_id from public.whatsmedi_provider_service_areas a left join public.whatsmedi_services s on s.account_id=a.account_id and s.provider_id=a.provider_id and s.capability_code=a.service_code and s.active=true where a.account_id=$1 and a.id=$2`, [event.tenant_id, event.aggregate_id])
      const current = coverage.rows[0]
      if (current?.active) {
        const candidates = await tx.query<{ id: string }>(`select id from public.whatsmedi_healthcare_intents where account_id=$1 and journey_status='UNSERVED' and consent_status='ACTIVE' and service_category=$2 and service_geography_ref=$3 and (distance_km is null or distance_km<=((select radius_km from public.whatsmedi_provider_service_areas where id=$4))) and (expires_at is null or expires_at>now())`, [event.tenant_id, current.service_category, current.origin_location_ref, event.aggregate_id])
        if (!current.service_id) throw new Error('Canonical service not found')
        for (const candidate of candidates.rows) await tx.query(`update public.whatsmedi_healthcare_intents set journey_status='MATCHED',matched_provider_id=$2,matched_service_id=$3,match_reason='SERVICEABLE_AFTER_COVERAGE_CHANGE',causation_event_id=$4,rematch_reason='SERVICEABLE_AFTER_COVERAGE_CHANGE',rematch_event_id=$4,version=version+1,updated_at=now() where id=$1 and journey_status='UNSERVED'`, [candidate.id, current.provider_id, current.service_id, event.id])
      }
      await tx.query(`update public.whatsmedi_domain_outbox set status='COMPLETED',processed_at=now(),updated_at=now() where id=$1`, [event.id])
      return 'processed'
    }).catch(async (error) => {
      if (claimedEventId) await this.db.query(`update public.whatsmedi_domain_outbox set status='FAILED',last_error=$2,attempt_count=attempt_count+1,available_at=now(),lease_owner=null,lease_expires_at=null,updated_at=now() where id=$1`, [claimedEventId, error instanceof Error ? error.message : String(error)])
      throw error
    })
  }
}
