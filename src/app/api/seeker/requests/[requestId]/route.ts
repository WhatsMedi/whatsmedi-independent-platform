import { badRequest } from '@/lib/api/v1/respond'
import { readGate5SeekerStatus } from '@/whatsmedi/carenetwork/seeker-return-supabase'
import { operationError, requireOperator } from '@/whatsmedi/operations/auth'

const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Authenticated, seeker-owned read of an already durable Gate 5 request.
 * It deliberately does not emit a transport message or expose provider data.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ requestId: string }> }
) {
  try {
    const actor = await requireOperator(request, false)
    const { requestId } = await context.params
    if (!uuid.test(requestId)) throw badRequest('Malformed seeker request')
    return Response.json(
      await readGate5SeekerStatus(actor.db, actor.authorization, requestId),
      { headers: { 'Cache-Control': 'no-store' } }
    )
  } catch (error) {
    return operationError(error)
  }
}
