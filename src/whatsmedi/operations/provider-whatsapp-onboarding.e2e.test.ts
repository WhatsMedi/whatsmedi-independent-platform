import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { OnboardingSimulator, signSimulatorEvent } from '@/whatsmedi/messaging/onboarding-simulator';
import { authorizeProviderCategory } from '@/whatsmedi/provider-experience/universal-provider-platform';
import { resolveProviderExperience } from '@/whatsmedi/provider-experience/service';
import { authorizeAccountAccess } from './account-authorization';
import {
  beginProviderActivation,
  decideProviderVerification,
  providerActivationStatus,
  registerCredentialDocument,
  reviewCredentialDocument,
} from './provider-activation';
import { createOperationalDatabase } from './testing/database';

describe('synthetic WhatsApp provider onboarding to authorized workspace (isolated)', () => {
  let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
  const provider = { accountId: randomUUID(), userId: randomUUID() };
  const reviewerId = randomUUID();
  const other = { accountId: randomUUID(), userId: randomUUID() };

  beforeAll(async () => {
    fixture = await createOperationalDatabase();
    for (const subject of [provider, other]) {
      await fixture.sql().query(
        "insert into auth.users values($1,$2,now())",
        [subject.userId, `91${subject.userId.replace(/-/g, '').slice(0, 10)}`],
      );
      await fixture.sql().query('insert into accounts(id,owner_user_id) values($1,$2)', [subject.accountId, subject.userId]);
      await fixture.sql().query("insert into profiles values($1,$2,'owner')", [subject.userId, subject.accountId]);
    }
    await fixture.sql().query("insert into auth.users values($1,'919900000001',now())", [reviewerId]);
    await fixture.sql().query("insert into profiles values($1,$2,'admin')", [reviewerId, provider.accountId]);
  }, 30000);

  afterAll(async () => { await fixture?.close(); });

  it('keeps intake non-sensitive, requires consent and independent review, then authorizes only the verified tenant workspace', async () => {
    const simulator = new OnboardingSimulator();
    const secret = 'synthetic-provider-onboarding-secret';
    const receive = (eventId: string, input: Record<string, unknown>) => {
      const rawBody = JSON.stringify({
        eventId,
        senderId: 'synthetic-provider-whatsapp-user',
        tenantId: provider.accountId,
        input,
      });
      return simulator.receive(rawBody, signSimulatorEvent(rawBody, secret), secret);
    };

    receive('wa-1', {});
    receive('wa-2', {});
    receive('wa-3', { name: 'Synthetic Pharmacy Owner' });
    receive('wa-4', { language: 'English' });
    receive('wa-5', { role: 'provider' });
    receive('wa-6', { consent: { necessary: true, messaging: true, noticeVersion: 'whatsapp-onboarding-v1' } });
    receive('wa-7', {
      providerDetails: {
        categorySlug: 'pharmacies',
        organisationName: 'Synthetic WhatsApp Pharmacy',
        workspaceName: 'Synthetic WhatsApp Pharmacy Digital Space',
      },
    });
    receive('wa-8', { text: 'CONFIRM' });
    receive('wa-9', {});
    receive('wa-10', {});

    const intake = simulator.session('synthetic-provider-whatsapp-user');
    expect(intake).toMatchObject({
      tenantId: provider.accountId,
      state: 'VERIFY_PENDING',
      role: 'provider',
      consent: { necessary: true, messaging: true, noticeVersion: 'whatsapp-onboarding-v1' },
      providerDetails: { categorySlug: 'pharmacies', providerType: 'PHARMACY' },
    });
    expect(JSON.stringify(intake?.providerDetails)).not.toMatch(/licen[cs]e|credential|document/i);

    const owner = await authorizeAccountAccess(fixture.db, { userId: provider.userId, minimumRole: 'agent' });
    const activationInput = {
      displayName: 'Synthetic Pharmacy Owner',
      organisationName: intake?.providerDetails?.organisationName ?? '',
      clinicName: intake?.providerDetails?.workspaceName ?? '',
      providerType: intake?.providerDetails?.providerType ?? '',
      channel: 'whatsapp' as const,
      credentialReferences: {
        drug_licence: 'private://synthetic-drug-licence',
        pharmacist_registration: 'private://synthetic-pharmacist-registration',
      },
    };
    const activation = await beginProviderActivation(fixture.db, owner, 'synthetic-whatsapp-provider-activation', activationInput);
    expect(activation).toMatchObject({
      providerType: 'PHARMACY',
      lifecycleState: 'pending_review',
      publicListingEnabled: false,
      regulatedServicesEnabled: false,
    });
    const replay = await beginProviderActivation(fixture.db, owner, 'synthetic-whatsapp-provider-activation', activationInput);
    expect(replay.providerId).toBe(activation.providerId);

    const reviewer = await authorizeAccountAccess(fixture.db, {
      userId: reviewerId,
      requestedAccountId: provider.accountId,
      minimumRole: 'admin',
    });
    const pdf = new Uint8Array([37, 80, 68, 70, 45, 49, 46, 55]);
    const licence = await registerCredentialDocument(fixture.db, owner, 'drug_licence', pdf, 'application/pdf');
    const pharmacist = await registerCredentialDocument(fixture.db, owner, 'pharmacist_registration', pdf, 'application/pdf');
    await expect(reviewCredentialDocument(fixture.db, owner, licence.documentId, 'approve', 'self review')).rejects.toThrow(/self-approval/i);
    await reviewCredentialDocument(fixture.db, reviewer, licence.documentId, 'approve', 'independent licence review');
    await reviewCredentialDocument(fixture.db, reviewer, pharmacist.documentId, 'approve', 'independent pharmacist review');
    await expect(decideProviderVerification(fixture.db, reviewer, activation.providerId, 'verify', 'independent provider review')).resolves.toMatchObject({
      verificationStatus: 'verified',
      publicListingEnabled: false,
      regulatedServicesEnabled: false,
    });

    const status = await providerActivationStatus(fixture.db, owner);
    expect(status).toMatchObject({ verification_status: 'verified', public_listing_enabled: false, regulated_services_enabled: false });
    const workspace = await resolveProviderExperience(fixture.db, owner);
    expect(workspace).toMatchObject({ accountId: provider.accountId, providerType: 'PHARMACY' });
    expect(workspace.entitlements.digitalClinic).toBe(true);
    const trial = await fixture.sql().query<{ days: number }>(
      "select (extract(epoch from ends_at-starts_at)/86400)::int days from whatsmedi_trial_entitlements where account_id=$1 and product='digital_clinic'",
      [provider.accountId],
    );
    expect(trial.rows).toEqual([{ days: 15 }]);

    expect(authorizeProviderCategory('pharmacies', {
      authenticated: true,
      actorAccountId: provider.accountId,
      requestedAccountId: provider.accountId,
      providerType: 'PHARMACY',
      verificationStatus: 'verified',
      credentialsComplete: true,
      organisationVerified: true,
      paused: false,
    })).toMatchObject({ permitted: true });
    expect(authorizeProviderCategory('pharmacies', {
      authenticated: true,
      actorAccountId: other.accountId,
      requestedAccountId: provider.accountId,
      providerType: 'PHARMACY',
      verificationStatus: 'verified',
      credentialsComplete: true,
      organisationVerified: true,
      paused: false,
    })).toMatchObject({ permitted: false, reason: 'cross_account' });
    await expect(authorizeAccountAccess(fixture.db, {
      userId: other.userId,
      requestedAccountId: provider.accountId,
      minimumRole: 'agent',
    })).rejects.toThrow();

    const audit = await fixture.sql().query<{ account_id: string; action: string }>(
      "select account_id,action from whatsmedi_ai_audit where account_id=$1 and action like 'provider.%'",
      [provider.accountId],
    );
    expect(audit.rows.map((row) => row.action)).toEqual(expect.arrayContaining([
      'provider.activation.created',
      'provider.credential.uploaded',
      'provider.credential.reviewed',
      'provider.verification.verified',
    ]));
    expect(audit.rows.every((row) => row.account_id === provider.accountId)).toBe(true);
  });
});
