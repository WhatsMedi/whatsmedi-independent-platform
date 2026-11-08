import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { getCurrentAccount, toErrorResponse, ForbiddenError } from '@/lib/auth/account'
import { supabaseAdmin } from '@/lib/flows/admin-client'
import { syntheticPreviewReply, validateClinicAssistantPlan } from '@/whatsmedi/ai-builder/clinic-assistant'
import { isApprovedDeveloperAccount } from '@/whatsmedi/ai-builder/developer-access'

export const runtime = 'nodejs'

function developerAllowed(accountId: string, role: string) {
  return isApprovedDeveloperAccount(accountId, role as 'owner' | 'admin' | 'agent' | 'viewer')
}

async function context() {
  const actor = await getCurrentAccount()
  if (!developerAllowed(actor.accountId, actor.role)) throw new ForbiddenError('Approved developer workspace membership is required')
  return actor
}

export async function POST(request: Request) {
  try {
    const actor = await context()
    const body = await request.json().catch(() => null) as { action?: string; projectId?: string; idempotencyKey?: string; plan?: unknown; message?: string } | null
    const db = supabaseAdmin()
    if (body?.action === 'create') {
      if (!body.idempotencyKey) return NextResponse.json({ error: 'Idempotency key required' }, { status: 400 })
      const existing = await db.from('whatsmedi_ai_clinic_builder_idempotency').select('project_id').eq('account_id', actor.accountId).eq('idempotency_key', body.idempotencyKey).maybeSingle()
      if (existing.error) throw existing.error
      if (existing.data?.project_id) {
        const prior = await db.from('whatsmedi_ai_clinic_builder_projects').select('*').eq('id', existing.data.project_id).eq('account_id', actor.accountId).eq('owner_user_id', actor.userId).maybeSingle()
        if (prior.error) throw prior.error
        return NextResponse.json({ project: prior.data, mode: 'synthetic-template', liveAi: false, idempotent: true })
      }
      const plan = validateClinicAssistantPlan(body.plan)
      const id = randomUUID(); const now = new Date().toISOString()
      const project = await db.from('whatsmedi_ai_clinic_builder_projects').insert({ id, account_id: actor.accountId, owner_user_id: actor.userId, template_key: plan.template, template_version: plan.version, configuration: plan.config, build_status: 'validated', provenance: { actorId: actor.userId, mode: 'synthetic-template' }, test_results: { validation: 'passed' }, created_at: now, updated_at: now }).select('*').single()
      if (project.error || !project.data) throw project.error ?? new Error('PROJECT_CREATE_FAILED')
      const version = await db.from('whatsmedi_ai_clinic_builder_versions').insert({ project_id: id, account_id: actor.accountId, version: plan.version, configuration: plan.config, validation_status: 'passed', actor_user_id: actor.userId })
      if (version.error) throw version.error
      const idem = await db.from('whatsmedi_ai_clinic_builder_idempotency').insert({ account_id: actor.accountId, idempotency_key: body.idempotencyKey, project_id: id })
      if (idem.error && idem.error.code !== '23505') throw idem.error
      return NextResponse.json({ project: project.data, mode: 'synthetic-template', liveAi: false }, { status: 201 })
    }
    if (body?.action === 'preview') {
      if (!body.projectId || typeof body.message !== 'string') return NextResponse.json({ error: 'Project and message are required' }, { status: 400 })
      const row = await db.from('whatsmedi_ai_clinic_builder_projects').select('*').eq('id', body.projectId).eq('account_id', actor.accountId).eq('owner_user_id', actor.userId).maybeSingle()
      if (row.error) throw row.error
      if (!row.data) return NextResponse.json({ error: 'Project access denied' }, { status: 404 })
      const plan = validateClinicAssistantPlan({ template: row.data.template_key, version: row.data.template_version, config: row.data.configuration })
      return NextResponse.json({ response: syntheticPreviewReply(plan, body.message), mode: 'synthetic-template', liveAi: false, projectId: row.data.id })
    }
    return NextResponse.json({ error: 'Unsupported builder action' }, { status: 400 })
  } catch (error) { return toErrorResponse(error) }
}

export async function GET() {
  try {
    const actor = await context()
    const { data, error } = await supabaseAdmin().from('whatsmedi_ai_clinic_builder_projects').select('*').eq('account_id', actor.accountId).eq('owner_user_id', actor.userId).order('updated_at', { ascending: false })
    if (error) throw error
    return NextResponse.json({ projects: data ?? [], liveAi: false })
  } catch (error) { return toErrorResponse(error) }
}
