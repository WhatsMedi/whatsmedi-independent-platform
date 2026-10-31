import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { authorizeAccountAccess } from './account-authorization';
import { beginProviderActivation } from './provider-activation';
import { careCircleStatus, createCareCircle, decideCareCircleInvitation, inviteToCareCircle, leaveCareCircle, revokeCareCircleMember } from './carecircle';
import { createOperationalDatabase } from './testing/database';

describe('CareCircle M1 (isolated)', () => {
  let fixture: Awaited<ReturnType<typeof createOperationalDatabase>>;
  const owner = { accountId: randomUUID(), userId: randomUUID(), type: 'PHARMACY' as const };
  const invited = { accountId: randomUUID(), userId: randomUUID(), type: 'DOCTOR' as const };
  const declined = { accountId: randomUUID(), userId: randomUUID(), type: 'PHARMACY' as const };
  let ownerProvider = ''; let invitedProvider = ''; let declinedProvider = ''; let circleId = '';
  const credentialReferences = (type: string) => type === 'PHARMACY' ? { drug_licence: 'private://drug', pharmacist_registration: 'private://pharmacist' } : { professional_registration: 'private://registration' };
  beforeAll(async () => {
    fixture = await createOperationalDatabase();
    for (const subject of [owner, invited, declined]) {
      await fixture.sql().query('insert into auth.users values($1,$2,now())', [subject.userId, `91${subject.userId.replace(/-/g, '').slice(0, 10)}`]);
      await fixture.sql().query('insert into accounts(id,owner_user_id) values($1,$2)', [subject.accountId, subject.userId]);
      await fixture.sql().query("insert into profiles values($1,$2,'owner')", [subject.userId, subject.accountId]);
      const actor = await authorizeAccountAccess(fixture.db, { userId: subject.userId, minimumRole: 'agent' });
      const result = await beginProviderActivation(fixture.db, actor, `carecircle-${subject.accountId}`, { displayName: `Synthetic ${subject.type}`, organisationName: `Synthetic ${subject.type} Organisation`, clinicName: `Synthetic ${subject.type} Practice`, providerType: subject.type, channel: 'web', credentialReferences: credentialReferences(subject.type) });
      if (subject === owner) ownerProvider = result.providerId;
      if (subject === invited) invitedProvider = result.providerId;
      if (subject === declined) declinedProvider = result.providerId;
    }
    await fixture.sql().query("update whatsmedi_provider_credentials set review_status='approved' where account_id in ($1,$2,$3)", [owner.accountId, invited.accountId, declined.accountId]);
    // Existing lifecycle fixtures pre-date the explicit B1.3 provider-verification decision.
    // They model a reviewer-approved, eligible provider without implying that pending review is approval.
    await fixture.sql().query("update whatsmedi_provider_activation_profiles set verification_status='verified' where account_id in ($1,$2,$3)", [owner.accountId, invited.accountId, declined.accountId]);
  }, 30000);
  afterAll(async () => { await fixture?.close(); });

  it('creates an independent network, accepts an eligible provider, and preserves separate tenants', async () => {
    const ownerActor = await authorizeAccountAccess(fixture.db, { userId: owner.userId, minimumRole: 'agent' });
    const invitedActor = await authorizeAccountAccess(fixture.db, { userId: invited.userId, minimumRole: 'agent' });
    const created = await createCareCircle(fixture.db, ownerActor, { name: 'Synthetic CareCircle', description: 'Private coordination network', branding: { accent: 'teal' } });
    expect(created).toMatchObject({ careCircleId: expect.any(String) });
    circleId = created.careCircleId;
    expect(circleId).toMatch(/^[0-9a-f-]{36}$/);
    const invitation = await inviteToCareCircle(fixture.db, ownerActor, circleId, invitedProvider);
    await expect(inviteToCareCircle(fixture.db, ownerActor, circleId, invitedProvider)).rejects.toThrow(/duplicate|unique/i);
    await expect(decideCareCircleInvitation(fixture.db, ownerActor, invitation.invitationId, 'accept')).rejects.toThrow(/access denied/i);
    await expect(inviteToCareCircle(fixture.db, invitedActor, circleId, declinedProvider)).rejects.toThrow(/owner required/i);
    await expect(decideCareCircleInvitation(fixture.db, invitedActor, invitation.invitationId, 'accept')).resolves.toMatchObject({ status: 'accepted' });
    const membership = await fixture.sql().query<{ member_account_id: string; member_provider_id: string; role: string }>('select member_account_id,member_provider_id,role from whatsmedi_care_circle_memberships where care_circle_id=$1 and member_provider_id=$2', [circleId, invitedProvider]);
    expect(membership.rows).toEqual([{ member_account_id: invited.accountId, member_provider_id: invitedProvider, role: 'member' }]);
    expect(invited.accountId).not.toBe(owner.accountId);
    await expect(careCircleStatus(fixture.db, invitedActor)).resolves.toMatchObject({ providerId: invitedProvider, memberships: [expect.objectContaining({ care_circle_id: circleId })] });
  });

  it('records decline, voluntary exit and owner revocation without deleting independent providers', async () => {
    const ownerActor = await authorizeAccountAccess(fixture.db, { userId: owner.userId, minimumRole: 'agent' });
    const invitedActor = await authorizeAccountAccess(fixture.db, { userId: invited.userId, minimumRole: 'agent' });
    const declinedActor = await authorizeAccountAccess(fixture.db, { userId: declined.userId, minimumRole: 'agent' });
    const declineInvitation = await inviteToCareCircle(fixture.db, ownerActor, circleId, declinedProvider);
    await expect(decideCareCircleInvitation(fixture.db, declinedActor, declineInvitation.invitationId, 'decline', 'Not participating')).resolves.toMatchObject({ status: 'declined' });
    await expect(leaveCareCircle(fixture.db, invitedActor, circleId)).resolves.toMatchObject({ status: 'left' });
    expect((await fixture.sql().query('select id from whatsmedi_providers where id=$1 and account_id=$2', [invitedProvider, invited.accountId])).rows).toHaveLength(1);
    const reinvitation = await inviteToCareCircle(fixture.db, ownerActor, circleId, invitedProvider);
    await decideCareCircleInvitation(fixture.db, invitedActor, reinvitation.invitationId, 'accept');
    await expect(revokeCareCircleMember(fixture.db, ownerActor, circleId, invitedProvider)).resolves.toMatchObject({ status: 'left' });
    await expect(revokeCareCircleMember(fixture.db, declinedActor, circleId, ownerProvider)).rejects.toThrow(/owner required/i);
    const audit = await fixture.sql().query<{ action: string }>("select action from whatsmedi_ai_audit where action like 'carecircle.%'");
    expect(audit.rows.map((row) => row.action)).toEqual(expect.arrayContaining(['carecircle.created', 'carecircle.invited', 'carecircle.invitation.accepted', 'carecircle.invitation.declined', 'carecircle.membership.left', 'carecircle.membership.revoked']));
  });
});
