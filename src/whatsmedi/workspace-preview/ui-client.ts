export type WorkspaceMessage = { id: string; role: 'user' | 'assistant'; content: string; createdAt: string };
export type WorkspaceConversation = { id: string; title: string; messages: WorkspaceMessage[]; updatedAt: string };
export const SYNTHETIC_STARTERS = [
  'My test patient is named Demo A, and the fictional appointment is on Tuesday. Please acknowledge this synthetic information.',
  "What was the test patient's name and which weekday did I mention?",
] as const;
export function isConversation(value: unknown): value is WorkspaceConversation {
  if (!value || typeof value !== 'object') return false;
  const c = value as Record<string, unknown>;
  return typeof c.id === 'string' && typeof c.title === 'string' && typeof c.updatedAt === 'string' && Array.isArray(c.messages) && c.messages.every(m => m && typeof m === 'object' && typeof m.id === 'string' && ['user','assistant'].includes(m.role) && typeof m.content === 'string' && typeof m.createdAt === 'string');
}
export function workspaceError(status: number) {
  if (status === 401) return 'Your session has expired. Reconnect to continue.';
  if (status === 403) return 'This preview is not authorised for this session or origin.';
  if (status === 404) return 'This private preview is not available in this environment.';
  if (status === 429) return 'Too many requests. Please wait before trying again.';
  if (status >= 500) return 'The workspace is temporarily unavailable. Your draft has been kept.';
  return 'This request could not be completed. Only the approved synthetic dialogue is supported.';
}
export async function workspaceRequest(body: Record<string, unknown>, csrf?: string, signal?: AbortSignal): Promise<Record<string, unknown>> {
  const response = await fetch('/api/private-workspace', {
    method: 'POST', credentials: 'same-origin', cache: 'no-store',
    headers: { 'content-type': 'application/json', ...(csrf ? { 'x-whatsmedi-csrf': csrf } : {}) },
    body: JSON.stringify(body), signal,
  });
  if (!response.ok) throw new Error(workspaceError(response.status));
  const data: unknown = await response.json().catch(() => null);
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('The workspace returned an unexpected response. Please reconnect.');
  return data as Record<string, unknown>;
}
