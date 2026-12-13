import { badRequest, fail, ok } from '@/lib/api/v1/respond';
import { checkBodyAccount, operationError, requireOperator } from '@/whatsmedi/operations/auth';
import { providerActivationStatus, setProviderPaused } from '@/whatsmedi/operations/provider-activation';
import { requireSameOrigin } from '@/whatsmedi/pharmacy/programme';
import { DigitalGrowthService, profileFromActivation, type DigitalGrowthStore } from '@/whatsmedi/pharmacy/digital-growth-service';
import { OperationalError } from '@/whatsmedi/operations/service';
import { parseDigitalGrowthAction } from './parse-action';
import { assertWhatsMediOrigin } from '@/lib/independent-runtime';
import { projectPharmacyCredentials } from '@/whatsmedi/pharmacy-network/credential-readback';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function trustedOrigin() {
  const value = process.env.WHATSMEDI_DIGITAL_GROWTH_ORIGIN ?? process.env.NEXT_PUBLIC_SITE_URL;
  if (!value) throw new OperationalError('Private partner origin is not configured', 'P0001');
  return assertWhatsMediOrigin(value);
}
function unavailableStore(): DigitalGrowthStore {
  return {
    read: async () => null,
    save: async () => { throw new OperationalError('Digital-growth settings persistence requires the separately approved B2.2 migration', 'P0001'); },
    pause: async () => undefined,
  };
}
function safeFailure(error: unknown) {
  if (error instanceof OperationalError && error.code === 'P0001') return fail('persistence_pending', error.message, 503, { 'Cache-Control': 'no-store' });
  return operationError(error);
}
async function serviceFor(actor: Awaited<ReturnType<typeof requireOperator>>) {
  const status = await providerActivationStatus(actor.db, actor.authorization);
  const profile = { ...profileFromActivation(status), accountId: actor.authorization.accountId };
  return { profile, status, service: new DigitalGrowthService(unavailableStore(), trustedOrigin()) };
}

export async function GET(request: Request) {
  try {
    const actor = await requireOperator(request, false);
    const { profile, status, service } = await serviceFor(actor);
    const workspace = await service.status(actor.authorization, profile);
    const response = ok({ ...workspace, credentialReadback: projectPharmacyCredentials(status) });
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  } catch (error) { return safeFailure(error); }
}
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const actor = await requireOperator(request);
    const body = await request.json();
    checkBodyAccount(body, actor.authorization.accountId);
    const command = parseDigitalGrowthAction(body);
    if (!['configure', 'pause', 'offboard'].includes(command.action)) throw badRequest('Use GET for this digital-growth action');
    const key = request.headers.get('idempotency-key');
    if (!key || key.length > 180) throw badRequest('Idempotency-Key required');
    const { profile, service } = await serviceFor(actor);
    if (command.action === 'configure') return ok(await service.configure(actor.authorization, profile, command.settings, key));
    const reason = command.reason ?? '';
    const lifecycle = command.action === 'pause'
      ? await service.pause(actor.authorization, profile, key, reason)
      : await service.offboard(actor.authorization, profile, key, reason);
    // Existing provider lifecycle owns durable pause state. No new Pharmacy state is written.
    await setProviderPaused(actor.db, actor.authorization, true);
    return ok(lifecycle);
  } catch (error) { return safeFailure(error); }
}
