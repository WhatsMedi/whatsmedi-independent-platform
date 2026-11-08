import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { createOperationalDatabase } from './testing/database';
import { authorizeAccountAccess } from './account-authorization';
import { PROVIDER_TYPE_REGISTRY, PROVIDER_TYPES } from '../provider-experience/provider-type-registry';
import {
  beginProviderActivation,
  providerActivationStatus,
  registerCredentialDocument,
  reviewCredentialDocument,
  decideProviderVerification,
  setProviderPaused,
} from './provider-activation';

// Disposable PostgreSQL only. These are synthetic identities and evidence;
// passing this suite never verifies a real professional or activates a service.
describe('all provider categories: private setup through independent review', () => {
  let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
  beforeAll(async () => {
    fixture = await createOperationalDatabase();
    // Use the actual category-policy migration and its prerequisites. The
    // registry's additional policy identifiers are not fake fixture seeds.
    for (const name of [
      '20260927110000_whatsmedi_gate4_operational_execution.sql',
      '20261003120000_whatsmedi_gate5_supply.sql',
      '20261101150000_whatsmedi_gate5_account_safe.sql',
      '20261103180000_whatsmedi_gate5_recovery.sql',
      '20261104153000_whatsmedi_provider_request_actions.sql',
      '20261104190000_whatsmedi_gate5_category_service_binding.sql',
    ]) await fixture.sql().exec(await readFile('supabase/migrations/' + name, 'utf8'));
  }, 30000);
  afterAll(async () => { await fixture?.close(); });

  it.each(PROVIDER_TYPES)('%s preserves credential, reviewer, pause and activation boundaries', async (providerType) => {
    const accountId = randomUUID();
    const ownerId = randomUUID();
    const reviewerId = randomUUID();
    const foreignAccountId = randomUUID();
    const foreignId = randomUUID();
    for (const userId of [ownerId, reviewerId, foreignId]) {
      await fixture.sql().query("insert into auth.users values($1,'919000000001',now())", [userId]);
    }
    for (const [id, userId] of [[accountId, ownerId], [foreignAccountId, foreignId]]) {
      await fixture.sql().query('insert into accounts(id,owner_user_id) values($1,$2)', [id, userId]);
      await fixture.sql().query("insert into profiles values($1,$2,'owner')", [userId, id]);
    }
    await fixture.sql().query("insert into profiles values($1,$2,'admin')", [reviewerId, accountId]);
    const owner = await authorizeAccountAccess(fixture.db, { userId: ownerId, requestedAccountId: accountId, minimumRole: 'agent' });
    const reviewer = await authorizeAccountAccess(fixture.db, { userId: reviewerId, requestedAccountId: accountId, minimumRole: 'admin' });
    const foreign = await authorizeAccountAccess(fixture.db, { userId: foreignId, requestedAccountId: foreignAccountId, minimumRole: 'agent' });
    const credentials = PROVIDER_TYPE_REGISTRY[providerType].credentials;
    const payload = {
      displayName: `SYNTHETIC ${providerType} owner`,
      organisationName: `SYNTHETIC ${providerType} organisation`,
      clinicName: `SYNTHETIC ${providerType} workspace`,
      providerType, channel: 'web',
      credentialReferences: Object.fromEntries(credentials.map(type => [type, `synthetic-reference-${type}`])),
    };
    const key = randomUUID();
    const created = await beginProviderActivation(fixture.db, owner, key, payload);
    expect(created).toMatchObject({ providerType, lifecycleState: 'pending_review', publicListingEnabled: false, regulatedServicesEnabled: false });
    expect((await beginProviderActivation(fixture.db, owner, key, payload)).providerId).toBe(created.providerId);
    const pending = await providerActivationStatus(fixture.db, owner);
    expect(pending.provider_type).toBe(providerType);
    expect(pending.credentials).toHaveLength(credentials.length);
    await expect(decideProviderVerification(fixture.db, reviewer, created.providerId, 'verify', 'Synthetic incomplete evidence check')).rejects.toThrow(/all required credentials/i);
    for (const type of credentials) {
      const doc = await registerCredentialDocument(fixture.db, owner, type, new Uint8Array([37,80,68,70,45,49]), 'application/pdf');
      await expect(reviewCredentialDocument(fixture.db, owner, doc.documentId, 'approve', 'Synthetic self review')).rejects.toThrow(/self-approval/i);
      await expect(reviewCredentialDocument(fixture.db, foreign, doc.documentId, 'approve', 'Synthetic foreign review')).rejects.toThrow(/outside account/i);
      await reviewCredentialDocument(fixture.db, reviewer, doc.documentId, 'approve', 'Synthetic independently reviewed fixture evidence');
    }
    await expect(decideProviderVerification(fixture.db, owner, created.providerId, 'verify', 'Synthetic self verification')).rejects.toThrow(/self-verification/i);
    await decideProviderVerification(fixture.db, reviewer, created.providerId, 'verify', 'Synthetic all required fixture documents reviewed');
    const verified = await providerActivationStatus(fixture.db, owner);
    expect(verified).toMatchObject({ verification_status: 'verified', public_listing_enabled: false, regulated_services_enabled: false });
    expect(verified.documents).toHaveLength(credentials.length);
    await setProviderPaused(fixture.db, owner, true);
    await expect(decideProviderVerification(fixture.db, reviewer, created.providerId, 'verify', 'Synthetic paused verification')).rejects.toThrow(/paused provider/i);
    await setProviderPaused(fixture.db, owner, false);
    const restored = await providerActivationStatus(fixture.db, owner);
    expect(restored).toMatchObject({ lifecycle_state: 'pending_review', public_listing_enabled: false, regulated_services_enabled: false });
  }, 30000);
});
