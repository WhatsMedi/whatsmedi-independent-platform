import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { createOperationalDatabase } from './testing/database';
import { authorizeAccountAccess } from './account-authorization';
import { beginProviderActivation, credentialDocumentAccess, providerActivationStatus, registerCredentialDocument, reviewerCredentialQueue, reviewCredentialDocument, setProviderPaused, uploadCredentialDocument } from './provider-activation';
import type { ProviderCredentialStorage } from './provider-credential-storage';

describe('universal provider activation (isolated)', () => {
  let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
  const doctor = { accountId: randomUUID(), userId: randomUUID() };
  const pharmacy = { accountId: randomUUID(), userId: randomUUID() };
  const reviewer = { userId: randomUUID() };
  beforeAll(async () => {
    fixture = await createOperationalDatabase();
    for (const subject of [doctor, pharmacy]) {
      await fixture.sql().query("insert into auth.users values($1,$2,now())", [subject.userId, `910${subject.userId.replace(/-/g, '').slice(0, 9)}`]);
      await fixture.sql().query('insert into accounts(id,owner_user_id) values($1,$2)', [subject.accountId, subject.userId]);
      await fixture.sql().query("insert into profiles values($1,$2,'owner')", [subject.userId, subject.accountId]);
    }
    await fixture.sql().query("insert into auth.users values($1,$2,now())", [reviewer.userId, '919999999999']);
    await fixture.sql().query("insert into profiles values($1,$2,'admin')", [reviewer.userId, pharmacy.accountId]);
  }, 30000);
  afterAll(async () => { await fixture?.close(); });

  it('provisions Doctor and Pharmacy through one tenant-isolated engine with distinct credential requirements', async () => {
    const db = fixture.db;
    const doctorActor = await authorizeAccountAccess(db, { userId: doctor.userId, minimumRole: 'agent' });
    const pharmacyActor = await authorizeAccountAccess(db, { userId: pharmacy.userId, minimumRole: 'agent' });
    const doctorResult = await beginProviderActivation(db, doctorActor, 'synthetic-doctor-activation', {
      displayName: 'Synthetic Doctor', organisationName: 'Synthetic Doctor Practice', clinicName: 'Synthetic Practice', providerType: 'DOCTOR', channel: 'web', credentialReferences: { professional_registration: 'private://doctor-registration' },
    });
    const pharmacyResult = await beginProviderActivation(db, pharmacyActor, 'synthetic-pharmacy-activation', {
      displayName: 'Synthetic Pharmacy Owner', organisationName: 'Synthetic Pharmacy', clinicName: 'Synthetic Pharmacy', providerType: 'PHARMACY', channel: 'web', credentialReferences: { drug_licence: 'private://drug-licence', pharmacist_registration: 'private://pharmacist-registration' },
    });
    expect(doctorResult.providerType).toBe('DOCTOR');
    expect(pharmacyResult.providerType).toBe('PHARMACY');
    expect(doctorResult.privatePresencePath).not.toBe(pharmacyResult.privatePresencePath);
    expect(doctorResult.lifecycleState).toBe('pending_review');
    expect(pharmacyResult.publicListingEnabled).toBe(false);
    expect(pharmacyResult.regulatedServicesEnabled).toBe(false);
    const doctorStatus = await providerActivationStatus(db, doctorActor);
    const pharmacyStatus = await providerActivationStatus(db, pharmacyActor);
    expect(doctorStatus.provider_type).toBe('DOCTOR');
    expect(pharmacyStatus.provider_type).toBe('PHARMACY');
    expect(doctorStatus.credentials).toHaveLength(1);
    expect(pharmacyStatus.credentials).toHaveLength(2);
    const types = await fixture.sql().query<{ account_id: string; provider_type: string }>('select account_id,provider_type from whatsmedi_organisations order by provider_type');
    expect(types.rows).toEqual(expect.arrayContaining([{ account_id: doctor.accountId, provider_type: 'DOCTOR' }, { account_id: pharmacy.accountId, provider_type: 'PHARMACY' }]));
    const credentials = await fixture.sql().query<{ account_id: string; credential_type: string; status: string }>('select account_id,credential_type,status from whatsmedi_provider_credentials order by credential_type');
    expect(credentials.rows.filter(row => row.account_id === doctor.accountId)).toEqual([{ account_id: doctor.accountId, credential_type: 'professional_registration', status: 'pending_review' }]);
    expect(credentials.rows.filter(row => row.account_id === pharmacy.accountId).map(row => row.credential_type)).toEqual(['drug_licence', 'pharmacist_registration']);
    await expect(beginProviderActivation(db, doctorActor, 'synthetic-doctor-invalid', {
      displayName: 'Synthetic Doctor', organisationName: 'Synthetic Doctor Practice', clinicName: 'Synthetic Practice', providerType: 'DOCTOR', channel: 'web', credentialReferences: { drug_licence: 'not-applicable' },
    })).rejects.toThrow(/professional_registration/);
    await expect(beginProviderActivation(db, doctorActor, 'synthetic-doctor-missing-references', {
      displayName: 'Synthetic Doctor', organisationName: 'Synthetic Doctor Practice', clinicName: 'Synthetic Practice', providerType: 'DOCTOR', channel: 'web', credentialReferences: undefined as unknown as { professional_registration: string },
    })).rejects.toThrow('Credential references required');
  });

  it('resumes idempotently, denies cross-tenant profile access, and permits only safe pause/resume', async () => {
    const db = fixture.db;
    const doctorActor = await authorizeAccountAccess(db, { userId: doctor.userId, minimumRole: 'agent' });
    const pharmacyActor = await authorizeAccountAccess(db, { userId: pharmacy.userId, minimumRole: 'agent' });
    const replay = await beginProviderActivation(db, doctorActor, 'synthetic-doctor-activation', {
      displayName: 'Synthetic Doctor', organisationName: 'Synthetic Doctor Practice', clinicName: 'Synthetic Practice', providerType: 'DOCTOR', channel: 'web', credentialReferences: { professional_registration: 'private://doctor-registration' },
    });
    const profiles = await fixture.sql().query<{ account_id: string; private_presence_path: string }>('select account_id,private_presence_path from whatsmedi_provider_activation_profiles');
    expect(profiles.rows.filter(row => row.account_id === doctor.accountId)).toHaveLength(1);
    expect(replay.privatePresencePath).toBe(profiles.rows.find(row => row.account_id === doctor.accountId)?.private_presence_path);
    const paused = await setProviderPaused(db, pharmacyActor, true);
    expect(paused.lifecycleState).toBe('paused');
    const own = await db.from('whatsmedi_provider_activation_profiles').select('account_id,lifecycle_state').eq('account_id', doctorActor.accountId);
    expect(own.data).toEqual([expect.objectContaining({ account_id: doctor.accountId, lifecycle_state: 'pending_review' })]);
    const resumed = await setProviderPaused(db, pharmacyActor, false);
    expect(resumed.lifecycleState).toBe('pending_review');
    const audit = await fixture.sql().query<{ action: string }>("select action from whatsmedi_ai_audit where action like 'provider.activation.%'");
    expect(audit.rows.map(row => row.action)).toEqual(expect.arrayContaining(['provider.activation.created', 'provider.activation.paused', 'provider.activation.resumed']));
  });

  it('stores pharmacy credential metadata privately and requires an independent reviewer', async () => {
    const db = fixture.db;
    const owner = await authorizeAccountAccess(db, { userId: pharmacy.userId, minimumRole: 'agent' });
    const reviewerActor = await authorizeAccountAccess(db, { userId: reviewer.userId, requestedAccountId: pharmacy.accountId, minimumRole: 'admin' });
    const uploaded = await registerCredentialDocument(db, owner, 'drug_licence', new Uint8Array([37, 80, 68, 70, 45, 49, 46, 55]), 'application/pdf');
    expect(uploaded.storageKey).toMatch(new RegExp(`^provider-credentials/${pharmacy.accountId}/`));
    expect(uploaded.storageKey).not.toContain('://');
    await expect(reviewCredentialDocument(db, owner, uploaded.documentId, 'approve', 'self approval')).rejects.toThrow(/self-approval/i);
    const approved = await reviewCredentialDocument(db, reviewerActor, uploaded.documentId, 'approve', 'licence reviewed against submitted evidence');
    expect(approved.status).toBe('approved');
    await expect(registerCredentialDocument(db, owner, 'drug_licence', new Uint8Array([1, 2, 3, 4]), 'application/pdf')).rejects.toThrow(/valid PDF/i);
    const document = await fixture.sql().query<{ status: string; reviewed_by: string; storage_key: string }>('select status,reviewed_by,storage_key from whatsmedi_provider_credential_documents where id=$1', [uploaded.documentId]);
    expect(document.rows[0]).toMatchObject({ status: 'approved', reviewed_by: reviewer.userId });
    expect(document.rows[0].storage_key).not.toMatch(/^https?:/);
  });

  it('uploads only through private storage, compensates failed metadata writes, and denies cross-tenant document access', async () => {
    const db = fixture.db;
    const owner = await authorizeAccountAccess(db, { userId: pharmacy.userId, minimumRole: 'agent' });
    const doctorActor = await authorizeAccountAccess(db, { userId: doctor.userId, minimumRole: 'agent' });
    const objects = new Map<string, Uint8Array>();
    const storage: ProviderCredentialStorage = {
      upload: async (key, bytes) => { objects.set(key, bytes); },
      download: async (key) => { const value = objects.get(key); if (!value) throw new Error('missing'); return value; },
      remove: async (key) => { objects.delete(key); },
    };
    const submitted = await uploadCredentialDocument(db, owner, 'pharmacist_registration', new Uint8Array([37, 80, 68, 70, 45, 49, 46, 55]), 'application/pdf', storage);
    expect(objects.has(submitted.storageKey)).toBe(true);
    const own = await credentialDocumentAccess(db, owner, submitted.documentId);
    expect(own.storage_key).toBe(submitted.storageKey);
    await expect(credentialDocumentAccess(db, doctorActor, submitted.documentId)).rejects.toThrow(/outside account/i);
    const reviewerActor = await authorizeAccountAccess(db, { userId: reviewer.userId, requestedAccountId: pharmacy.accountId, minimumRole: 'admin' });
    await expect(reviewerCredentialQueue(db, reviewerActor)).resolves.toEqual(expect.arrayContaining([expect.objectContaining({ id: submitted.documentId, credential_type: 'pharmacist_registration' })]));
    await expect(uploadCredentialDocument(db, owner, 'drug_licence', new Uint8Array([37, 80, 68, 70, 45]), 'application/pdf', storage)).rejects.toThrow();
    expect(objects.size).toBe(1);
    await expect(uploadCredentialDocument(db, owner, 'professional_registration', new Uint8Array([37, 80, 68, 70, 45]), 'application/pdf', storage)).rejects.toThrow(/not required/i);
    const oversized = new Uint8Array(5 * 1024 * 1024 + 1); oversized.set([37, 80, 68, 70, 45]);
    await expect(uploadCredentialDocument(db, owner, 'pharmacist_registration', oversized, 'application/pdf', storage)).rejects.toThrow(/5 MB/i);
  });
});
