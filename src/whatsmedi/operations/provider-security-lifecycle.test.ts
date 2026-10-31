import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { authorizeAccountAccess } from './account-authorization';
import { createOperationalDatabase } from './testing/database';
import {
  beginProviderActivation,
  decideProviderVerification,
  providerActivationStatus,
  registerCredentialDocument,
  reviewCredentialDocument,
  setProviderPaused,
} from './provider-activation';
import { createCareCircle, inviteToCareCircle } from './carecircle';

describe('B1.3 provider security and lifecycle (isolated)', () => {
  let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
  const pharmacy = { accountId: randomUUID(), userId: randomUUID() };
  const pharmacyB = { accountId: randomUUID(), userId: randomUUID() };
  const doctor = { accountId: randomUUID(), userId: randomUUID() };
  const doctorReviewer = randomUUID();
  const pharmacyBReviewer = randomUUID();
  const pharmacyAgent = randomUUID();
  let pharmacyProvider = '';
  let pharmacyBProvider = '';
  let doctorProvider = '';
  let circleId = '';

  beforeAll(async () => {
    fixture = await createOperationalDatabase();
    for (const subject of [pharmacy, pharmacyB, doctor]) {
      await fixture.sql().query("insert into auth.users values($1,$2,now())", [subject.userId, `91${subject.userId.replace(/-/g, '').slice(0, 10)} `]);
      await fixture.sql().query('insert into accounts(id,owner_user_id) values($1,$2)', [subject.accountId, subject.userId]);
      await fixture.sql().query("insert into profiles values($1,$2,'owner')", [subject.userId, subject.accountId]);
    }
    await fixture.sql().query("insert into auth.users values($1,'919999000001',now())", [doctorReviewer]);
    await fixture.sql().query("insert into profiles values($1,$2,'admin')", [doctorReviewer, doctor.accountId]);
    await fixture.sql().query("insert into auth.users values($1,'919999000002',now())", [pharmacyAgent]);
    await fixture.sql().query("insert into profiles values($1,$2,'agent')", [pharmacyAgent, pharmacy.accountId]);
    await fixture.sql().query("insert into auth.users values($1,'919999000003',now())", [pharmacyBReviewer]);
    await fixture.sql().query("insert into profiles values($1,$2,'admin')", [pharmacyBReviewer, pharmacyB.accountId]);
    const pharmacyActor = await authorizeAccountAccess(fixture.db, { userId: pharmacy.userId, minimumRole: 'agent' });
    const pharmacyBActor = await authorizeAccountAccess(fixture.db, { userId: pharmacyB.userId, minimumRole: 'agent' });
    const doctorActor = await authorizeAccountAccess(fixture.db, { userId: doctor.userId, minimumRole: 'agent' });
    pharmacyProvider = (await beginProviderActivation(fixture.db, pharmacyActor, 'b13-pharmacy', { displayName: 'Synthetic Pharmacy', organisationName: 'Synthetic Pharmacy', clinicName: 'Synthetic Pharmacy', providerType: 'PHARMACY', channel: 'web', credentialReferences: { drug_licence: 'private://licence', pharmacist_registration: 'private://pharmacist' } })).providerId;
    pharmacyBProvider = (await beginProviderActivation(fixture.db, pharmacyBActor, 'b13-pharmacy-b', { displayName: 'Synthetic Pharmacy B', organisationName: 'Synthetic Pharmacy B', clinicName: 'Synthetic Pharmacy B', providerType: 'PHARMACY', channel: 'web', credentialReferences: { drug_licence: 'private://licence-b', pharmacist_registration: 'private://pharmacist-b' } })).providerId;
    doctorProvider = (await beginProviderActivation(fixture.db, doctorActor, 'b13-doctor', { displayName: 'Synthetic Doctor', organisationName: 'Synthetic Doctor', clinicName: 'Synthetic Practice', providerType: 'DOCTOR', channel: 'web', credentialReferences: { professional_registration: 'private://registration' } })).providerId;
  }, 30000);

  afterAll(async () => { await fixture?.close(); });

  it('denies CareCircle invitation until a separately authorised reviewer explicitly verifies all required evidence', async () => {
    const pharmacyActor = await authorizeAccountAccess(fixture.db, { userId: pharmacy.userId, minimumRole: 'agent' });
    const doctorActor = await authorizeAccountAccess(fixture.db, { userId: doctor.userId, minimumRole: 'agent' });
    const reviewer = await authorizeAccountAccess(fixture.db, { userId: doctorReviewer, requestedAccountId: doctor.accountId, minimumRole: 'admin' });
    const circle = await createCareCircle(fixture.db, pharmacyActor, { name: 'B1.3 Synthetic Network' });
    circleId = circle.careCircleId;
    await expect(inviteToCareCircle(fixture.db, pharmacyActor, circleId, doctorProvider)).rejects.toThrow(/explicit provider verification/i);
    const original = await registerCredentialDocument(fixture.db, doctorActor, 'professional_registration', new Uint8Array([37, 80, 68, 70, 45, 49]), 'application/pdf');
    await expect(reviewCredentialDocument(fixture.db, doctorActor, original.documentId, 'approve', 'self')).rejects.toThrow(/self-approval/i);
    await reviewCredentialDocument(fixture.db, reviewer, original.documentId, 'request_correction', 'Please provide a clearer registration record');
    const replacement = await registerCredentialDocument(fixture.db, doctorActor, 'professional_registration', new Uint8Array([37, 80, 68, 70, 45, 50]), 'application/pdf');
    expect(replacement.documentId).not.toBe(original.documentId);
    expect(replacement.storageKey).not.toBe(original.storageKey);
    const history = await fixture.sql().query<{ id: string; status: string }>('select id,status from whatsmedi_provider_credential_documents where provider_id=$1 order by submitted_at', [doctorProvider]);
    expect(history.rows).toEqual(expect.arrayContaining([expect.objectContaining({ id: original.documentId, status: 'superseded' }), expect.objectContaining({ id: replacement.documentId, status: 'pending_review' })]));
    await expect(reviewCredentialDocument(fixture.db, reviewer, original.documentId, 'approve', 'rewrite')).rejects.toThrow(/pending credential document/i);
    await reviewCredentialDocument(fixture.db, reviewer, replacement.documentId, 'approve', 'Evidence reviewed by independent reviewer');
    await expect(inviteToCareCircle(fixture.db, pharmacyActor, circleId, doctorProvider)).rejects.toThrow(/explicit provider verification/i);
    await expect(decideProviderVerification(fixture.db, reviewer, doctorProvider, 'verify', 'All required evidence independently approved')).resolves.toMatchObject({ verificationStatus: 'verified', publicListingEnabled: false, regulatedServicesEnabled: false });
    await expect(inviteToCareCircle(fixture.db, pharmacyActor, circleId, doctorProvider)).resolves.toMatchObject({ status: 'pending' });
  });

  it('fails closed for partial, correction-requested and rejected mandatory pharmacy credentials', async () => {
    const owner = await authorizeAccountAccess(fixture.db, { userId: pharmacyB.userId, minimumRole: 'agent' });
    const reviewer = await authorizeAccountAccess(fixture.db, { userId: pharmacyBReviewer, requestedAccountId: pharmacyB.accountId, minimumRole: 'admin' });
    await expect(decideProviderVerification(fixture.db, reviewer, pharmacyBProvider, 'verify', 'No documents')).rejects.toThrow(/all required credentials/i);
    const licence = await registerCredentialDocument(fixture.db, owner, 'drug_licence', new Uint8Array([37, 80, 68, 70, 45, 49]), 'application/pdf');
    await reviewCredentialDocument(fixture.db, reviewer, licence.documentId, 'approve', 'Licence reviewed');
    await expect(decideProviderVerification(fixture.db, reviewer, pharmacyBProvider, 'verify', 'Only one document')).rejects.toThrow(/all required credentials/i);
    const pharmacist = await registerCredentialDocument(fixture.db, owner, 'pharmacist_registration', new Uint8Array([37, 80, 68, 70, 45, 50]), 'application/pdf');
    await reviewCredentialDocument(fixture.db, reviewer, pharmacist.documentId, 'request_correction', 'Registration is incomplete');
    await expect(decideProviderVerification(fixture.db, reviewer, pharmacyBProvider, 'verify', 'Correction requested')).rejects.toThrow(/all required credentials/i);
    const rejectedReplacement = await registerCredentialDocument(fixture.db, owner, 'pharmacist_registration', new Uint8Array([37, 80, 68, 70, 45, 51]), 'application/pdf');
    await reviewCredentialDocument(fixture.db, reviewer, rejectedReplacement.documentId, 'reject', 'Evidence rejected');
    await expect(decideProviderVerification(fixture.db, reviewer, pharmacyBProvider, 'verify', 'Rejected evidence')).rejects.toThrow(/all required credentials/i);
    const pharmacyActor = await authorizeAccountAccess(fixture.db, { userId: pharmacy.userId, minimumRole: 'agent' });
    await expect(inviteToCareCircle(fixture.db, pharmacyActor, circleId, pharmacyBProvider)).rejects.toThrow(/explicit provider verification/i);
  });

  it('invalidates eligibility when the provider is paused and confines activation metadata to the provider owner', async () => {
    const doctorActor = await authorizeAccountAccess(fixture.db, { userId: doctor.userId, minimumRole: 'agent' });
    const doctorReviewerActor = await authorizeAccountAccess(fixture.db, { userId: doctorReviewer, requestedAccountId: doctor.accountId, minimumRole: 'admin' });
    const unrelatedAgent = await authorizeAccountAccess(fixture.db, { userId: pharmacyAgent, requestedAccountId: pharmacy.accountId, minimumRole: 'agent' });
    const ownerStatus = await providerActivationStatus(fixture.db, doctorActor);
    expect(ownerStatus.provider_id).toBe(doctorProvider);
    expect(ownerStatus).not.toHaveProperty('storage_key');
    await expect(providerActivationStatus(fixture.db, doctorReviewerActor)).rejects.toThrow(/owned provider/i);
    await expect(providerActivationStatus(fixture.db, unrelatedAgent)).rejects.toThrow(/owned provider/i);
    await setProviderPaused(fixture.db, doctorActor, true);
    await expect(decideProviderVerification(fixture.db, doctorReviewerActor, doctorProvider, 'verify', 'Cannot verify while paused')).rejects.toThrow(/paused provider/i);
    await expect(decideProviderVerification(fixture.db, doctorReviewerActor, doctorProvider, 'suspend', 'Suspended for synthetic safety test')).resolves.toMatchObject({ verificationStatus: 'suspended' });
    const pharmacyActor = await authorizeAccountAccess(fixture.db, { userId: pharmacy.userId, minimumRole: 'agent' });
    await expect(inviteToCareCircle(fixture.db, pharmacyActor, circleId, doctorProvider)).rejects.toThrow(/explicit provider verification/i);
  });
});
