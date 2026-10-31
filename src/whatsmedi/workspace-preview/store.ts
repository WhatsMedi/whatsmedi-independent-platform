import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'

export type WorkspaceMessage = { id: string; role: 'user' | 'assistant'; content: string; createdAt: string; correlationId?: string }
export type WorkspaceConversation = { id: string; tenantId: string; subjectId: string; title: string; status: 'open'; messages: WorkspaceMessage[]; createdAt: string; updatedAt: string }
export type WorkspacePrivateSession = Readonly<{ tenantId: string; subjectId: string; consentActive: boolean; revoked: boolean; expiresAt: string }>
type State = { conversations: WorkspaceConversation[]; idempotency: Record<string, string>; sessions?: Record<string, WorkspacePrivateSession> }

const file = () => process.env.WHATSMEDI_WORKSPACE_STORE ?? '.whatsmedi-private-workspace.json'
async function load(): Promise<State> { try { return JSON.parse(await readFile(file(), 'utf8')) as State } catch { return { conversations: [], idempotency: {} } } }
async function save(state: State) { const target = file(); await mkdir(dirname(target), { recursive: true }); const tmp = `${target}.${randomUUID()}.tmp`; await writeFile(tmp, JSON.stringify(state), 'utf8'); await rename(tmp, target) }
function owned(c: WorkspaceConversation, tenantId: string, subjectId: string) { return c.tenantId === tenantId && c.subjectId === subjectId }

export async function listConversations(tenantId: string, subjectId: string) { return (await load()).conversations.filter((c) => owned(c, tenantId, subjectId)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)) }
export async function createConversation(tenantId: string, subjectId: string) { const state = await load(); const now = new Date().toISOString(); const conversation: WorkspaceConversation = { id: randomUUID(), tenantId, subjectId, title: 'New synthetic conversation', status: 'open', messages: [], createdAt: now, updatedAt: now }; state.conversations.push(conversation); await save(state); return conversation }
export async function createPrivateSession(id: string, session: WorkspacePrivateSession) { const state = await load(); state.sessions ??= {}; state.sessions[id] = session; await save(state); return session }
export async function getPrivateSession(id: string) { return (await load()).sessions?.[id] ?? null }
export async function revokePrivateSession(id: string) { const state = await load(); const session = state.sessions?.[id]; if (!session) return null; state.sessions![id] = Object.freeze({ ...session, revoked: true }); await save(state); return state.sessions![id] }
export function isPrivateSessionActive(session: WorkspacePrivateSession | null, now = Date.now()) { return Boolean(session && !session.revoked && session.consentActive && Number.isFinite(Date.parse(session.expiresAt)) && Date.parse(session.expiresAt) > now) }
export async function appendTurn(input: { conversationId: string; tenantId: string; subjectId: string; message: string; response: string; correlationId: string; idempotencyKey: string }) {
  const state = await load(); const replay = state.idempotency[input.idempotencyKey]; if (replay) return state.conversations.find((c) => c.id === replay) ?? null
  const conversation = state.conversations.find((c) => c.id === input.conversationId); if (!conversation || !owned(conversation, input.tenantId, input.subjectId)) return null
  const now = new Date().toISOString(); conversation.messages.push({ id: randomUUID(), role: 'user', content: input.message, createdAt: now }, { id: randomUUID(), role: 'assistant', content: input.response, createdAt: now, correlationId: input.correlationId }); conversation.title = input.message.slice(0, 60); conversation.updatedAt = now; state.idempotency[input.idempotencyKey] = conversation.id; await save(state); return conversation
}
