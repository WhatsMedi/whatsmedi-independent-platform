import { badRequest, fail, ok } from '@/lib/api/v1/respond';
import { checkBodyAccount, operationError, requireOperator } from '@/whatsmedi/operations/auth';
import { providerActivationStatus, setProviderPaused } from '@/whatsmedi/operations/provider-activation';
import { requireSameOrigin } from '@/whatsmedi/pharmacy/programme';
import { DigitalGrowthService, profileFromActivation, type DigitalGrowthStore } from '@/whatsmedi/pharmacy/digital-growth-service';
import { OperationalError } from '@/whatsmedi/operations/service';
import { createDigitalGrowthPersistence } from '@/whatsmedi/pharmacy/digital-growth-persistence';
import { parseDigitalGrowthAction } from './parse-action';
import { assertWhatsMediOrigin } from '@/lib/independent-runtime';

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
async function serviceFor(actor: Awaited<ReturnType<typeof requireOperator>>, request: Request) {
  const status = await providerActivationStatus(actor.db, actor.authorization);
  const profile = { ...profileFromActivation(status), accountId: actor.authorization.accountId };
  // Default OFF. Only an explicitly approved staging installation may enable
  // this private settings path. Never enable it through request data or CRM API keys.
  const enabled = process.env.VERCEL_ENV === 'preview' &&
    process.env.WHATSMEDI_PHARMACY_SETTINGS_PERSISTENCE === 'approved' &&
    !request.headers.has('authorization');
  const store = unavailableStore();
  if (enabled) {
    const persistence = createDigitalGrowthPersistence(actor.db, actor.authorization);
    store.read = async (candidate) => {
      // Preserve the existing status view for pharmacies that cannot yet save.
      if (candidate.verificationStatus !== 'verified' || candidate.lifecycleState !== 'pending_review')
        return null;
      return persistence.read(candidate);
    };
    store.save = persistence.save;
  }
  return { profile, service: new DigitalGrowthService(store, trustedOrigin()) };
}

export async function GET(request: Request) {
  try {
    const actor = await requireOperator(request, false);
    const { profile, service } = await serviceFor(actor, request);
    return ok(await service.status(actor.authorization, profile));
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
    const { profile, service } = await serviceFor(actor, request);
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
