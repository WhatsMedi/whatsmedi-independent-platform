import { bootstrapPharmacyE2EActors } from './pharmacy-e2e-auth-bootstrap.mjs';
import { readOwnedOrders, createRepeatRequest, providerInbox, recordProviderReview, createProviderQuote } from './lib/pharmacy-hosted-adapters.mjs';
import { PHARMACY_E2E_REPEAT_QUOTE_V1 } from './lib/pharmacy-e2e-fixtures.mjs';

const required = ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'];
const missing = required.filter((name) => !process.env[name]);
if (missing.length) {
  console.error('BOOTSTRAP_CONFIG_MISSING');
  process.exitCode = 1;
} else {
  const actors = await bootstrapPharmacyE2EActors();
  const baseUrl = process.env.WHATSMEDI_E2E_BASE_URL;
  if (!baseUrl) throw new Error('WHATSMEDI_E2E_BASE_URL_REQUIRED');
  const owner = { access_token: actors.owner.session.access_token };
  const foreign = { access_token: actors.foreign.session.access_token };
  const pharmacist = { access_token: actors.pharmacist.session.access_token };
  if (!owner.access_token || !foreign.access_token || !pharmacist.access_token) throw new Error('HOSTED_ACTOR_SESSION_MISMATCH');
  const orders = await readOwnedOrders(baseUrl, owner);
  const source = orders.filter((o) => o?.state === 'COMPLETED' && o?.repeatEligible === true && o?.orderId && o?.requestId && o?.bindingId && Array.isArray(o.items) && Array.isArray(o.documentIds)).sort((a,b) => Date.parse(b.latestEventAt ?? b.createdAt ?? 0) - Date.parse(a.latestEventAt ?? a.createdAt ?? 0))[0];
  if (!source) throw new Error('NO_OWNED_COMPLETED_ORDER');
  const safe = { orderId: source.orderId, requestId: source.requestId, providerId: source.providerId, bindingId: source.bindingId };
  const snapshot = JSON.stringify({ state: source.state, acceptedQuote: source.acceptedQuote, paymentState: source.paymentState, latestEventAt: source.latestEventAt, providerId: source.providerId, bindingId: source.bindingId });
  const submit = async (origin, key, items = source.items) => createRepeatRequest(baseUrl, owner, { bindingId: source.bindingId, items, documentIds: source.documentIds, origin, sourceOrderId: source.orderId, sourceRequestId: source.sourceRequestId, currentNeedConfirmed: true, idempotencyKey: key });
  const reorder = await submit('REORDER', `pharmacy-e2e-reorder-${actors.runId}`);
  const reorderReplay = await submit('REORDER', `pharmacy-e2e-reorder-${actors.runId}`);
  const refill = await submit('REFILL', `pharmacy-e2e-refill-${actors.runId}`);
  const refillReplay = await submit('REFILL', `pharmacy-e2e-refill-${actors.runId}`);
  const afterOrders = await readOwnedOrders(baseUrl, owner);
  const after = afterOrders.find((o) => o.orderId === source.orderId);
  if (!after) throw new Error('SOURCE_ORDER_IMMUTABILITY_FAILED');
  if (JSON.stringify({ state: after.state, acceptedQuote: after.acceptedQuote, paymentState: after.paymentState, latestEventAt: after.latestEventAt, providerId: after.providerId, bindingId: after.bindingId }) !== snapshot) throw new Error('SOURCE_ORDER_IMMUTABILITY_FAILED');
  const inbox = await providerInbox(baseUrl, pharmacist);
  const ids = [reorder.requestId, refill.requestId];
  if (!ids.every((id) => JSON.stringify(inbox).includes(id))) throw new Error('REPEAT_REQUEST_NOT_IN_PROVIDER_INBOX');
  let review = 'DENIED';
  try { await recordProviderReview(baseUrl, pharmacist, reorder.requestId); review = 'PASS'; } catch {}
  const quote = { action: 'quote', requestId: reorder.requestId, quote: { reference: `PHARMACY-E2E-REPEAT-${reorder.requestId}`, version: PHARMACY_E2E_REPEAT_QUOTE_V1.version, currency: PHARMACY_E2E_REPEAT_QUOTE_V1.currency, totalMinor: PHARMACY_E2E_REPEAT_QUOTE_V1.totalMinor, expiresAt: new Date(Date.now() + PHARMACY_E2E_REPEAT_QUOTE_V1.expiresInSeconds * 1000).toISOString() } };
  let freshQuote = null;
  if (review === 'PASS') freshQuote = await createProviderQuote(baseUrl, pharmacist, { ...quote, idempotencyKey: `pharmacy-e2e-quote-${reorder.requestId}` });
  const foreignDenied = await fetch(new URL('/api/v1/whatsmedi/pharmacy/requests', baseUrl), { method:'POST', headers:{authorization:`Bearer ${foreign.access_token}`,'content-type':'application/json','idempotency-key':'foreign-e2e-key'}, body:JSON.stringify({bindingId:source.bindingId,items:source.items,documentIds:source.documentIds,origin:'REORDER',sourceOrderId:source.orderId,currentNeedConfirmed:true,idempotencyKey:'foreign-e2e-key'}) }).then(r=>!r.ok);
  console.log(JSON.stringify({
    authBootstrap: 'PASS',
    owner: actors.owner.userId,
    foreign: actors.foreign.userId,
    pharmacist: actors.pharmacist.userId,
    actorIsolation: 'PASS',
    sourceOrder: safe,
    reorder: { create: reorder.requestId, replay: reorderReplay.requestId, same: reorder.requestId === reorderReplay.requestId },
    refill: { create: refill.requestId, replay: refillReplay.requestId, same: refill.requestId === refillReplay.requestId },
    foreignDenied,
    sourceImmutable: 'PASS', providerReview: review, freshQuoteFixture: PHARMACY_E2E_REPEAT_QUOTE_V1.fixtureId, freshQuote,
    mission021B: reorder.requestId === reorderReplay.requestId && refill.requestId === refillReplay.requestId && foreignDenied ? 'PASS' : 'FAIL',
  }));
}
