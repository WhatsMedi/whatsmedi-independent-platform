import {
  operationError,
  checkBodyAccount,
  requireOperator,
} from '@/whatsmedi/operations/auth';
import {
  experience,
  resolveProviderExperience,
  valueLedger,
  createProviderHandoff,
  consumeProviderHandoff,
} from '@/whatsmedi/provider-experience/service';
import { composeDashboard } from '@/whatsmedi/provider-experience/composer';
import { badRequest, ok } from '@/lib/api/v1/respond';
export async function GET(request: Request) {
  try {
    const actor = await requireOperator(request, false),
      db = actor.db;
    const query = new URL(request.url).searchParams;
    if (query.get('view') === 'ledger')
      return ok(
        await valueLedger(
          db,
          actor.authorization,
          query.get('period') ?? '7d',
          query.get('financial') === 'true',
          { start: query.get('start'), end: query.get('end') }
        )
      );
    const context = await resolveProviderExperience(db, actor.authorization);
    const ledger = context.permissions.includes('value:read')
      ? await valueLedger(db, actor.authorization, query.get('period') ?? '7d')
      : null;
    return ok({ context, dashboard: composeDashboard(context, ledger) });
  } catch (error) {
    return operationError(error);
  }
}
export async function POST(request: Request) {
  try {
    const actor = await requireOperator(request),
      db = actor.db,
      body = await request.json();
    checkBodyAccount(body, actor.authorization.accountId);
    if (body.action === 'handoff_create')
      return ok(
        await createProviderHandoff(db, actor.authorization, body.destination)
      );
    if (body.action === 'handoff_use')
      return ok(await consumeProviderHandoff(db, actor.authorization, body.token));
    if (body.action === 'assign_role')
      return ok(
        await experience(db, actor.authorization, 'assign_role', {
          userId: body.userId,
          role: body.role,
        })
      );
    throw badRequest('Unknown action');
  } catch (error) {
    return operationError(error);
  }
}
