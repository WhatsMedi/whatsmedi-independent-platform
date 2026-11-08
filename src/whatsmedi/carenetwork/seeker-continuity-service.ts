import { requireAuthenticatedSeeker, type AuthenticatedSeeker } from '@/lib/auth/seeker'
import { supabaseAdmin } from '@/lib/flows/admin-client'
import { deriveSeekerContinuity, type ContinuityInput, type SeekerContinuitySnapshot } from './seeker-continuity'

export type ContinuitySourceLoader = (seeker: AuthenticatedSeeker) => Promise<readonly ContinuityInput[]>

type SourceRow = Record<string, unknown>
const text = (row: SourceRow, key: string) => typeof row[key] === 'string' ? row[key] as string : null
const sourceRows = async (table: string, seeker: AuthenticatedSeeker, columns: string, statuses?: string[], statusColumn = 'status') => {
  let query = supabaseAdmin().from(table).select(columns).eq('account_id', seeker.accountId).eq('person_id', seeker.personId)
  if (statuses?.length) query = query.in(statusColumn, statuses)
  const result = await query
  if (result.error) throw new Error(`Continuity source unavailable: ${table}`)
  return (result.data ?? []) as unknown as SourceRow[]
}

export async function loadActiveJourneySources(seeker: AuthenticatedSeeker): Promise<readonly ContinuityInput[]> {
  const rows = await sourceRows('whatsmedi_journeys', seeker, 'id,state,definition_code,updated_at', ['CREATED', 'INTAKE', 'NEED_IDENTIFIED', 'SERVICE_SELECTED', 'ACTION_PENDING', 'ACTION_COMPLETED', 'ACTION_FAILED', 'FOLLOW_UP_DUE', 'FOLLOW_UP_COMPLETED'], 'state')
  return rows.map((row) => {
    const status = text(row, 'state') ?? 'CREATED'
    // Existing commitments belong in Today; Next is reserved for proposed actions.
    const bucket = ['ACTION_COMPLETED', 'FOLLOW_UP_COMPLETED'].includes(status) ? 'later' : 'now'
    return { id: `journey:${String(row.id)}`, kind: 'active_journey', title: text(row, 'definition_code') ?? 'Care journey in progress', summary: status, state: bucket, sourceType: 'SERVICE_REQUEST' as const, sourceId: String(row.id), recordedAt: text(row, 'updated_at') ?? new Date().toISOString(), actionable: bucket === 'now', actionType: bucket === 'now' ? 'continue_journey' : 'review_journey', journeyId: String(row.id), provenance: 'whatsmedi_journeys', priority: bucket === 'now' ? 90 : 50, bucket: bucket as 'now' | 'later' }
  })
}

export async function loadOutcomeSources(seeker: AuthenticatedSeeker): Promise<readonly ContinuityInput[]> {
  const rows = await sourceRows('whatsmedi_outcomes', seeker, 'id,outcome_type,result,created_at,journey_id,appointment_id,status', ['recorded', 'closed'])
  return rows.map((row) => ({ id: `outcome:${String(row.id)}`, kind: 'outcome', title: text(row, 'outcome_type') ?? 'Outcome recorded', summary: text(row, 'result') ?? undefined, sourceType: 'OUTCOME' as const, sourceId: String(row.id), recordedAt: text(row, 'created_at') ?? new Date().toISOString(), actionable: false, journeyId: text(row, 'journey_id'), provenance: 'whatsmedi_outcomes', priority: 10, bucket: 'later' as const }))
}

export async function loadReportSources(seeker: AuthenticatedSeeker): Promise<readonly ContinuityInput[]> {
  const rows = await sourceRows('whatsmedi_health_documents', seeker, 'id,document_type,title,extraction_status,verification_status,recorded_at')
  return rows.filter((row) => ['report', 'lab_report', 'diagnostic_report', 'diagnostic_document'].includes(text(row, 'document_type') ?? '')).map((row) => {
    const status = text(row, 'extraction_status') ?? 'not_processed'
    const pending = status !== 'completed'
    return { id: `report:${String(row.id)}`, kind: 'report', title: status === 'failed' ? 'Report processing failed' : pending ? 'Report awaiting processing' : 'Report record available', summary: `${status}; verification: ${text(row, 'verification_status') ?? 'unknown'}`, sourceType: 'REPORT' as const, sourceId: String(row.id), recordedAt: text(row, 'recorded_at') ?? new Date().toISOString(), actionable: pending, actionType: pending ? 'review_report' : 'view_report', provenance: 'whatsmedi_health_documents', priority: pending ? 75 : 15, bucket: pending ? 'now' as const : 'later' as const }
  })
}

export async function loadProviderRelationshipSources(seeker: AuthenticatedSeeker): Promise<readonly ContinuityInput[]> {
  const rows = await sourceRows('whatsmedi_appointments', seeker, 'id,provider_id,status,scheduled_at,updated_at', ['pending', 'confirmed', 'completed'])
  return rows.filter((row) => text(row, 'provider_id')).map((row) => ({ id: `provider:${String(row.id)}`, kind: 'provider_relationship', title: 'Care provider relationship', summary: text(row, 'status') ?? undefined, sourceType: 'PROVIDER_DECISION' as const, sourceId: String(row.id), recordedAt: text(row, 'updated_at') ?? text(row, 'scheduled_at') ?? new Date().toISOString(), actionable: false, providerId: text(row, 'provider_id'), provenance: 'whatsmedi_appointments', priority: 12, bucket: 'later' as const }))
}

export async function loadSeekerContinuitySources(seeker: AuthenticatedSeeker): Promise<readonly ContinuityInput[]> {
  const { data, error } = await supabaseAdmin()
    .from('whatsmedi_follow_ups')
    .select('id,status,follow_up_type,scheduled_at,metadata')
    .eq('account_id', seeker.accountId)
    .eq('person_id', seeker.personId)
    .in('status', ['scheduled', 'due', 'active', 'pending'])
    .order('scheduled_at', { ascending: true })
  if (error) throw error
  const followUps = (data ?? []).map((row) => {
    const dueAt = typeof row.scheduled_at === 'string' ? row.scheduled_at : null
    const due = dueAt ? Date.parse(dueAt) <= Date.now() : false
    return {
      id: String(row.id),
      kind: 'follow_up',
      title: due ? 'Follow-up due' : 'Upcoming follow-up',
      summary: typeof row.follow_up_type === 'string' ? row.follow_up_type : undefined,
      sourceType: 'FOLLOW_UP' as const,
      sourceId: String(row.id),
      recordedAt: dueAt ?? new Date().toISOString(),
      dueAt,
      actionable: true,
      actionType: 'follow_up',
      provenance: 'whatsmedi_follow_ups',
      priority: due ? 80 : 30,
      bucket: due ? 'now' as const : 'later' as const,
    }
  })
  const [journeys, reports, outcomes, providers] = await Promise.all([
    loadActiveJourneySources(seeker), loadReportSources(seeker), loadOutcomeSources(seeker), loadProviderRelationshipSources(seeker),
  ])
  return [...journeys, ...followUps, ...reports, ...outcomes, ...providers]
}

/** Read-only orchestration over canonical authorised sources. */
export async function getSeekerContinuitySnapshot(load: ContinuitySourceLoader = loadSeekerContinuitySources, now = new Date().toISOString()): Promise<SeekerContinuitySnapshot> {
  const seeker = await requireAuthenticatedSeeker()
  return deriveSeekerContinuity(seeker.personId, await load(seeker), now)
}
