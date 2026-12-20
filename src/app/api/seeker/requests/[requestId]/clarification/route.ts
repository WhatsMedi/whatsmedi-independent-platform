import { badRequest, forbidden } from '@/lib/api/v1/respond'
import { seekerClarificationReply } from '@/whatsmedi/carenetwork/service'
import {
  checkBodyAccount,
  operationError,
  requireOperator,
} from '@/whatsmedi/operations/auth'

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Secure-web reply to a durable provider clarification. The server resolves
 * actor/account from the authenticated session; the SQL authority binds that
 * actor to the original conversation and owned person before it can write.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ requestId: string }> }
) {
  try {
    if (request.headers.get('origin') !== new URL(request.url).origin)
      throw forbidden('Same-origin reply required')
    if (request.headers.has('authorization'))
      throw forbidden('Seeker clarification replies require an authenticated browser session')
    const actor = await requireOperator(request)
    const { requestId } = await context.params
    if (!uuid.test(requestId)) throw badRequest('Malformed seeker request')
    const body: unknown = await request.json()
    if (!body || typeof body !== 'object' || Array.isArray(body))
      throw badRequest('Clarification reply must be an object')
    const input = body as Record<string, unknown>
    checkBodyAccount(input, actor.authorization.accountId)
    if ('actorId' in input || 'providerId' in input || 'personId' in input)
      throw badRequest('Clarification identity is server-derived')
    if (typeof input.clarificationId !== 'string' || !uuid.test(input.clarificationId))
      throw badRequest('Malformed clarification reference')
    if (!Number.isInteger(input.version) || (input.version as number) < 1)
      throw badRequest('Malformed provider request version')
    if (typeof input.reply !== 'string' || !input.reply.trim() || input.reply.trim().length > 2000)
      throw badRequest('Clarification reply is required')
    const key = request.headers.get('idempotency-key') ?? ''
    if (!key || key.length > 200) throw badRequest('Idempotency key is required')
    return Response.json(
      await seekerClarificationReply(actor.db, actor.authorization, {
        requestId,
        key,
        version: input.version as number,
        clarificationId: input.clarificationId,
        reply: input.reply.trim(),
      })
    )
  } catch (error) {
    return operationError(error)
  }
}
