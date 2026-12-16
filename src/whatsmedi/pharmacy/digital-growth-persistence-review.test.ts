import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createOperationalDatabase } from '../operations/testing/database';
import { authorizeAccountAccess } from '../operations/account-authorization';
import { beginProviderActivation } from '../operations/provider-activation';
import { createDigitalGrowthPersistence } from './digital-growth-persistence';
import { DigitalGrowthService } from './digital-growth-service';

describe('review-only pharmacy growth persistence on disposable PostgreSQL', () => {
  it('enforces ownership, explicit verification, replay protection, audit and browser-role denial', async () => {
    const fixture = await createOperationalDatabase();
    const sql = fixture.sql();
    const accountId = randomUUID(), userId = randomUUID(), other = randomUUID(), otherAccount = randomUUID();
    try {
      // Only this disposable fixture: reproduce the hosted service_role's RLS
      // bypass and request role claim; do not grant any browser role access.
      await sql.exec(`alter role service_role bypassrls;
        create or replace function auth.role() returns text language sql stable as
        $wm_fixture$select coalesce(nullif(current_setting('request.jwt.claim.role',true),''),'service_role')$wm_fixture$;`);
      await sql.exec(await readFile(join(process.cwd(), 'docs/pharmacy-unified-v8/digital-growth-persistence.review.sql'), 'utf8'));
      await sql.query("insert into auth.users values($1,'919999000001',now()),($2,'919999000002',now())", [userId, other]);
      await sql.query('insert into accounts(id,owner_user_id) values($1,$2)', [accountId, userId]);
      await sql.query("insert into profiles values($1,$2,'owner')", [userId, accountId]);
      await sql.query('insert into accounts(id,owner_user_id) values($1,$2)', [otherAccount, other]);
      await sql.query("insert into profiles values($1,$2,'owner')", [other, otherAccount]);
      const actor = await authorizeAccountAccess(fixture.db,{userId,minimumRole:'agent'});
      const provider = await beginProviderActivation(fixture.db,actor,'synthetic-growth-activation',{
        displayName:'Synthetic owner',organisationName:'Synthetic pharmacy',clinicName:'Synthetic pharmacy',
        providerType:'PHARMACY',channel:'web',
        credentialReferences:{drug_licence:'fixture:licence',pharmacist_registration:'fixture:registration'},
      });
      const settings = {enabledServices:['local_presence'],businessHours:'09:00-18:00',profileSummary:'Synthetic description'};
      async function asRole<T>(role: 'service_role' | 'anon' | 'authenticated', action: () => Promise<T>): Promise<T> {
        await sql.exec('set role ' + role);
        try {
          const identity = await sql.query<{ role: string }>('select current_user::text as role');
          expect(identity.rows[0].role).toBe(role);
          await sql.query("select set_config('request.jwt.claim.role',$1,false)", [role]);
          return await action();
        } finally {
          await sql.exec('reset role');
          await sql.query("select set_config('request.jwt.claim.role','',false)");
        }
      }
      const call = (who: string, key: string, value: unknown, scope = accountId) => sql.query(
        'select public.whatsmedi_pharmacy_growth_settings_op($1,$2,$3,$4,$5::jsonb) as result',
        [scope,who,provider.providerId,key,value===null?null:JSON.stringify(value)],
      );
      const run = (who: string, key: string, value: unknown, scope = accountId) =>
        asRole('service_role', () => call(who,key,value,scope));
      await expect(run(userId,'save-1',settings)).rejects.toThrow(/Eligible owned pharmacy/);
      // Synthetic fixture only: verification is established directly for this storage test.
      await sql.query("update public.whatsmedi_provider_activation_profiles set verification_status='verified' where provider_id=$1",[provider.providerId]);
      await expect(run(other,'save-1',settings)).rejects.toMatchObject({code:'42501'});
      await expect(run(other,'save-1',settings,otherAccount)).rejects.toMatchObject({code:'42501'});
      for (const role of ['anon','authenticated'] as const) {
        await expect(asRole(role, () => call(userId,'browser-save',settings))).rejects.toMatchObject({code:'42501'});
        await expect(asRole(role, () => sql.query('select * from public.whatsmedi_pharmacy_growth_settings'))).rejects.toMatchObject({code:'42501'});
        await expect(asRole(role, () => sql.query('select * from public.whatsmedi_pharmacy_growth_receipts'))).rejects.toMatchObject({code:'42501'});
      }
      await expect(run(userId,'invalid-1',{...settings,publicListingEnabled:true})).rejects.toThrow(/Invalid settings command/);
      await expect(run(userId,'invalid-2',{...settings,enabledServices:['checkout']})).rejects.toThrow(/Invalid settings values/);
      expect((await run(userId,'save-1',settings)).rows).toEqual([{result:{settings,replayed:false}}]);
      expect((await run(userId,'read',null)).rows).toEqual([{result:{settings}}]);
      expect((await run(userId,'save-1',settings)).rows).toEqual([{result:{settings,replayed:true}}]);
      await expect(run(userId,'save-1',{...settings,profileSummary:'Different'})).rejects.toThrow(/Idempotency conflict/);
      // Exercise the same service/store boundary the HTTP route will use.
      // The fixture RPC transport executes on the same connection under SET ROLE.
      const profile = {
        accountId, providerId: provider.providerId, providerType: 'PHARMACY',
        privatePresencePath: '/provider/' + provider.providerId,
        verificationStatus: 'verified', lifecycleState: 'pending_review',
        publicListingEnabled: false, regulatedServicesEnabled: false,
      };
      const persistence = createDigitalGrowthPersistence(fixture.db, actor);
      const service = new DigitalGrowthService({
        ...persistence,
        pause: async () => { throw new Error('Pause belongs to canonical lifecycle'); },
      }, 'https://partner.whatsmedi.com');
      await expect(asRole('service_role', () => service.configure(actor, profile, settings, 'save-1')))
        .resolves.toMatchObject({ settings, storefrontPreview: { state: 'private_preview', publicListingEnabled: false } });
      await expect(asRole('service_role', () => service.status(actor, profile)))
        .resolves.toMatchObject({ settings, publicListingEnabled: false, regulatedServicesEnabled: false });
      await expect(persistence.read({ ...profile, accountId: otherAccount })).rejects.toMatchObject({ code: '42501' });
      const audit = await sql.query("select count(*)::int as n from public.whatsmedi_ai_audit where account_id=$1 and action='pharmacy.digital_growth.settings_saved'",[accountId]);
      expect(audit.rows).toEqual([{n:1}]);
      const grants=await sql.query("select has_function_privilege('anon','public.whatsmedi_pharmacy_growth_settings_op(uuid,uuid,uuid,text,jsonb)','execute') as anon, has_function_privilege('authenticated','public.whatsmedi_pharmacy_growth_settings_op(uuid,uuid,uuid,text,jsonb)','execute') as authenticated");
      expect(grants.rows).toEqual([{anon:false,authenticated:false}]);
      await sql.query("update public.whatsmedi_provider_activation_profiles set lifecycle_state='paused' where provider_id=$1",[provider.providerId]);
      await expect(run(userId,'save-2',settings)).rejects.toThrow(/Eligible owned pharmacy/);
      await expect(run(userId,'read-paused',null)).rejects.toThrow(/Eligible owned pharmacy/);
    } finally { await fixture.close(); }
  },30000);
});
