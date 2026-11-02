import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { appendTurn, createConversation, createPrivateSession, getPrivateSession, isPrivateSessionActive, listConversations, revokePrivateSession } from '@/whatsmedi/workspace-preview/store'
import { executeGovernedSyntheticFixture } from '@/whatsmedi/workspace-preview/governed-service'
import { routeUniversalConversation } from '@/whatsmedi/medcaregpt/universal-entry-router'
import { resolveWorkspaceActor, workspaceActorOwnsSession, type WorkspaceActor } from '@/whatsmedi/workspace-preview/auth'
import { toErrorResponse } from '@/lib/auth/account'

export const runtime = 'nodejs'
const SESSION = 'wm_private_workspace'; const CSRF = 'wm_private_csrf'
const PERMITTED_SYNTHETIC_DIALOGUE = new Set([
  'My test patient is named Demo A, and the fictional appointment is on Tuesday. Please acknowledge this synthetic information.',
  'What was the test patient\'s name and which weekday did I mention?',
])
function enabled() { return process.env.WHATSMEDI_PRIVATE_SYNTHETIC_WORKSPACE === '1' && (process.env.NODE_ENV === 'development' || process.env.WHATSMEDI_PRIVATE_PREVIEW_ENABLED === '1') }
function deny(message: string, status = 403) { return NextResponse.json({ error: message }, { status }) }
function sessionValue(request:Request){const cookie=request.headers.get('cookie')??'';return cookie.match(new RegExp(`${SESSION}=([^;]+)`))?.[1]??null}
async function session(request: Request, actor: WorkspaceActor) { const value=sessionValue(request);const candidate=value?await getPrivateSession(value):null;return isPrivateSessionActive(candidate) && workspaceActorOwnsSession(actor, candidate)?candidate:null }
function csrf(request: Request) { const cookie = request.headers.get('cookie') ?? ''; const token = cookie.match(new RegExp(`${CSRF}=([^;]+)`))?.[1]; return token && token === request.headers.get('x-whatsmedi-csrf') }

export async function POST(request: Request) {
  if (!enabled()) return deny('Private synthetic workspace is disabled.', 404)
  const body = await request.json().catch(() => null) as { action?: string; message?: string; conversationId?: string; idempotencyKey?: string } | null
  if (body?.action === 'session') {
    let identity: WorkspaceActor
    try { identity = await resolveWorkspaceActor() } catch (error) { return toErrorResponse(error) }
    const origin = request.headers.get('origin'); const configuredOrigin = process.env.WHATSMEDI_SITE_ORIGIN; const originAllowed = Boolean(origin && ((configuredOrigin && origin === configuredOrigin) || (!configuredOrigin && origin.startsWith('http://localhost:')))); if (!originAllowed) return deny('Approved private workspace origin required.')
    const cookie = request.headers.get('cookie') ?? ''
    const prior=sessionValue(request);const previous=prior?await getPrivateSession(prior):null;const sid=previous && workspaceActorOwnsSession(identity, previous)?prior!:randomUUID();if(!previous || !workspaceActorOwnsSession(identity, previous))await createPrivateSession(sid,Object.freeze({tenantId:identity.tenantId,subjectId:identity.userId,consentActive:true,revoked:false,expiresAt:new Date(Date.now()+60*60*1000).toISOString()}))
    const token = cookie.match(new RegExp(`${CSRF}=([^;]+)`))?.[1] ?? randomUUID()
    const secure = origin?.startsWith('https://') === true
    const response = NextResponse.json({ csrf: token, synthetic: true }); response.cookies.set(SESSION, sid, { httpOnly: true, sameSite: 'strict', secure, path: '/' }); response.cookies.set(CSRF, token, { httpOnly: false, sameSite: 'strict', secure, path: '/' }); return response
  }
  let identity: WorkspaceActor
  try { identity = await resolveWorkspaceActor() } catch (error) { return toErrorResponse(error) }
  const actor = await session(request, identity); if (!actor || !csrf(request)) return deny('Authenticated private session and CSRF token required.')
  if(body?.action==='revoke'){const value=sessionValue(request);if(value)await revokePrivateSession(value);return NextResponse.json({synthetic:true,revoked:true})}
  const conversations = await listConversations(actor.tenantId, actor.subjectId)
  if (body?.action === 'list') return NextResponse.json({ conversations, synthetic: true })
  if (body?.action === 'get') { const conversation = conversations.find((item) => item.id === body.conversationId); return conversation ? NextResponse.json({ conversation, synthetic: true }) : deny('Conversation access denied.', 404) }
  if (body?.action === 'search') { const query = typeof body.message === 'string' ? body.message.toLowerCase() : ''; return NextResponse.json({ conversations: conversations.filter((item) => item.title.toLowerCase().includes(query) || item.messages.some((message) => message.content.toLowerCase().includes(query))), synthetic: true }) }
  // Retention policy is intentionally not available in this private fixture; do not silently delete durable evidence.
  if (body?.action === 'delete') return deny('Conversation deletion is unavailable until a retained-record policy is approved.', 409)
  if (body?.action === 'new') return NextResponse.json({ conversation: await createConversation(actor.tenantId, actor.subjectId), synthetic: true })
  if (body?.action !== 'send' || !body.conversationId || !body.idempotencyKey || !body.message) return deny('Only the approved synthetic dialogue is permitted.', 400)
  if (!PERMITTED_SYNTHETIC_DIALOGUE.has(body.message)) {
    const route = routeUniversalConversation(body.message)
    return deny(route.message, route.action === 'human_handoff' ? 422 : 400)
  }
  const conversation = conversations.find((item) => item.id === body.conversationId)
  if (!conversation) return deny('Conversation access denied.', 404)
  const governed = await executeGovernedSyntheticFixture(body.idempotencyKey, conversation.messages.map(({role,content}) => ({role,content}))).catch(() => null)
  if (!governed) return deny('Governed synthetic execution unavailable.', 503)
  const updatedConversation = await appendTurn({ conversationId: body.conversationId, tenantId: actor.tenantId, subjectId: actor.subjectId, message: body.message, response: governed.content, correlationId: governed.correlationId, idempotencyKey: body.idempotencyKey }); if (!updatedConversation) return deny('Conversation access denied.', 404)
  return NextResponse.json({ conversation: updatedConversation, provenance: { correlationId: governed.correlationId, auditRef: governed.auditRef, provenanceRef: governed.provenanceRef, mode: 'synthetic-governed-platform', providerWorkflow: 'not-enabled' } })
}
