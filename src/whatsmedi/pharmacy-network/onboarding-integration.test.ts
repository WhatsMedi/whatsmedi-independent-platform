import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createOperationalDatabase } from '@/whatsmedi/operations/testing/database';
import { authorizeAccountAccess } from '@/whatsmedi/operations/account-authorization';
import { beginProviderActivation, providerActivationStatus, uploadCredentialDocument, credentialDocumentAccess, reviewCredentialDocument } from '@/whatsmedi/operations/provider-activation';
import { parseEarlyAccessInput } from '@/whatsmedi/early-access/contract';
import { registerEarlyAccess } from '@/whatsmedi/early-access/service';
import { SupabaseEarlyAccessStore } from '@/whatsmedi/early-access/supabase-store';
import { DigitalGrowthService, profileFromActivation } from '@/whatsmedi/pharmacy/digital-growth-service';
import { projectPharmacyCredentials } from './credential-readback';
import { SupabasePrivateDisclosureRepository } from './supabase-private-disclosure-repository';
import { parseSavedDisclosureReceipt } from './saved-disclosure-view';
import { createWebsitePreview } from './website-preview';

describe('WPN controlled onboarding integration (isolated fixture, not browser E2E)', () => {
  it('moves from interest to separately authorized owner, private credential review and read-only dashboard without opening publication', async () => {
    const fixture = await createOperationalDatabase();
    try {
      const owner = randomUUID(), account = randomUUID(), reviewer = randomUUID(), outsider = randomUUID(), otherAccount = randomUUID();
      const input = parseEarlyAccessInput({audience:'provider_organization',fullName:'Fictional owner',email:'wpn-fixture@example.invalid',organizationName:'Fictional UP pharmacy',organizationType:'PHARMACY',contactRole:'owner',privacyNoticeAcknowledged:true,marketingOptIn:false});
      // Load the actual isolated migration, never the hosted database.
      await fixture.sql().exec('set search_path to public, extensions');
      await fixture.sql().exec((await readFile(join(process.cwd(),'supabase/migrations/20261031180000_early_access_registrations.sql'),'utf8')).replace(/^\uFEFF/,''));
      await fixture.sql().exec('reset search_path');
      const collectionAccount = randomUUID();
      await fixture.sql().query('insert into accounts(id) values($1)',[collectionAccount]);
      const interests = new SupabaseEarlyAccessStore(fixture.db);
      const request = {tenantId:collectionAccount,input,idempotencyKey:'wpn-fixture-interest-0001',privacyNoticeVersion:'synthetic-only'};
      const receipt = await registerEarlyAccess(interests,request);
      expect(receipt.kind).toBe('created');
      await fixture.reopen();
      const persisted = await interests.findByIdempotency(collectionAccount,request.idempotencyKey);
      expect(persisted).toMatchObject({id:receipt.registrationId,correlationId:receipt.correlationId,organizationType:'PHARMACY',privacyNoticeVersion:'synthetic-only',marketingOptIn:false});
      expect(await registerEarlyAccess(interests,request)).toMatchObject({kind:'duplicate',correlationId:receipt.correlationId});
      await expect(registerEarlyAccess(interests,{...request,input:{...input,organizationName:'Changed premises'}})).rejects.toThrow(/Idempotency key/);
      expect(await interests.findByIdempotency(otherAccount,request.idempotencyKey)).toBeNull();
      const audit = await fixture.sql().query<{event_type:string;correlation_id:string}>('select event_type,correlation_id from early_access_registration_audit where registration_id=$1',[receipt.registrationId]);
      expect(audit.rows).toEqual([{event_type:'recorded',correlation_id:receipt.correlationId}]);
      const privileges = await fixture.sql().query<{anonymous_read:boolean;authenticated_read:boolean}>("select has_table_privilege('anon','early_access_registrations','SELECT') as anonymous_read, has_table_privilege('authenticated','early_access_registrations','SELECT') as authenticated_read");
      expect(privileges.rows).toEqual([{anonymous_read:false,authenticated_read:false}]);
      // Explicitly fixture-created accounts and confirmed phone, not granted by the interest receipt.
      await fixture.sql().query('insert into auth.users values($1,$2,now()),($3,$4,now()),($5,$6,now())',[owner,'910000000001',reviewer,'910000000002',outsider,'910000000003']);
      await fixture.sql().query('insert into accounts(id,owner_user_id) values($1,$2),($3,$4)',[account,owner,otherAccount,outsider]);
      await fixture.sql().query("insert into profiles values($1,$2,'owner'),($3,$2,'admin'),($4,$5,'owner')",[owner,account,reviewer,outsider,otherAccount]);
      const actor = await authorizeAccountAccess(fixture.db,{userId:owner,minimumRole:'agent'});
      const independent = await authorizeAccountAccess(fixture.db,{userId:reviewer,requestedAccountId:account,minimumRole:'admin'});
      const foreign = await authorizeAccountAccess(fixture.db,{userId:outsider,minimumRole:'agent'});
      const command = {displayName:input.fullName,organisationName:'Fictional UP pharmacy',clinicName:'Fictional UP pharmacy',providerType:'PHARMACY',channel:'web' as const,credentialReferences:{drug_licence:'synthetic-only-licence',pharmacist_registration:'synthetic-only-pharmacist'}};
      const provision = await beginProviderActivation(fixture.db,actor,'wpn-fixture-activation-0001',command);
      const again = await beginProviderActivation(fixture.db,actor,'wpn-fixture-activation-0001',command);
      expect(again.providerId).toBe(provision.providerId);
      expect(provision).toMatchObject({providerType:'PHARMACY',publicListingEnabled:false,regulatedServicesEnabled:false});
      const bytes = new Uint8Array([37,80,68,70,45,49,46,55]);
      const objects = new Map<string,Uint8Array>();
      const storage = {upload:async(key:string,value:Uint8Array)=>{objects.set(key,value);},download:async(key:string)=>{const v=objects.get(key);if(!v)throw Error('Missing fixture');return v;},remove:async(key:string)=>{objects.delete(key);}};
      for(const type of ['drug_licence','pharmacist_registration']){
        const doc = await uploadCredentialDocument(fixture.db,actor,type,bytes,'application/pdf',storage);
        expect(objects.has(doc.storageKey)).toBe(true);
        await expect(credentialDocumentAccess(fixture.db,foreign,doc.documentId)).rejects.toThrow();
        await expect(reviewCredentialDocument(fixture.db,actor,doc.documentId,'approve','self approval')).rejects.toThrow(/self-approval/i);
        await expect(reviewCredentialDocument(fixture.db,independent,doc.documentId,'approve','Fictional evidence review')).resolves.toMatchObject({status:'approved'});
      }
      const status = await providerActivationStatus(fixture.db,actor);
      expect(status.documents).toHaveLength(2);
      expect(status.documents.every(d=>d.status==='approved')).toBe(true);
      const readback = projectPharmacyCredentials(status);
      expect(readback.credentials).toEqual([{type:'drug_licence',status:'approved'},{type:'pharmacist_registration',status:'approved'}]);
      expect(readback.publicationAuthorized).toBe(false);
      expect(readback.regulatoryReadiness).toBe('not_assessed');
      const profile = {...profileFromActivation(status),accountId:actor.accountId};
      const growth = new DigitalGrowthService({read:async()=>null,save:async()=>{throw Error('Persistence pending');},pause:async()=>undefined},'http://localhost:3111');
      await expect(growth.status(actor,profile)).resolves.toMatchObject({providerId:provision.providerId,requiresAuthentication:true,publicListingEnabled:false,regulatedServicesEnabled:false});
      await expect(growth.status(foreign,profile)).rejects.toThrow(/Cross-account/);
      await expect(providerActivationStatus(fixture.db,foreign)).rejects.toThrow();
      // Continue the same provisioned account through the actual RPC candidate,
      // durable storage and private website readback. No additional identity.
      await fixture.sql().exec(await readFile(join(process.cwd(),'docs/wpn/private-disclosure-rpc-candidate.sql'),'utf8'));
      const drafts = new SupabasePrivateDisclosureRepository(fixture.db);
      const now = new Date();
      const observedAt = new Date(now.getTime()-60000).toISOString();
      const draftCommand = {
        profile:{legalName:'Fictional UP pharmacy',category:'retail',premisesAddress:'Synthetic premises',district:'Gautam Buddha Nagar',pinCode:'201301',jurisdiction:'IN-UP'},
        csv:'Brand,Quantity\nFictional A,5\nFictional B,0',
        observedAt,commandKey:randomUUID(),expectedVersion:0,
      };
      expect(await drafts.latest(actor)).toBeNull();
      const saved = await drafts.save(actor,draftCommand,now);
      expect(saved).toMatchObject({version:1,replayed:false,publicationAuthorized:false,stock:[{medicine:'Fictional A',availability:'in_stock'},{medicine:'Fictional B',availability:'out_of_stock'}]});
      await fixture.reopen();
      const persistedDraft = parseSavedDisclosureReceipt(await drafts.latest(actor));
      expect(persistedDraft).toMatchObject({id:saved.id,version:1,observedAt,publicationAuthorized:false,disclosure:draftCommand.profile,stock:saved.stock});
      expect(await drafts.save(actor,draftCommand,now)).toMatchObject({id:saved.id,version:1,replayed:true});
      await expect(drafts.latest(foreign)).rejects.toThrow('OWNED_PHARMACY_REQUIRED');
      await expect(drafts.save(independent,draftCommand,now)).rejects.toThrow('OWNED_PHARMACY_REQUIRED');
      const privatePage = createWebsitePreview(
        {accountId:account,providerId:provision.providerId,slug:'fictional-up-pharmacy'},
        {accountId:account,providerId:provision.providerId,profile:persistedDraft.disclosure,licences:[],pharmacist:null,stock:persistedDraft.stock,stockAsOf:persistedDraft.observedAt},
      );
      expect(privatePage).toMatchObject({previewOnly:true,publicationAuthorized:false});
      expect(privatePage.html).toContain('Fictional A');
      expect(privatePage.html).toContain('Out of stock');
      expect(privatePage.html).toContain('Photograph withheld');
      expect(privatePage.html).not.toContain('synthetic-only-licence');
      const after = await providerActivationStatus(fixture.db,actor);
      expect(after).toMatchObject({public_listing_enabled:false,regulated_services_enabled:false});
      expect(after.documents).toHaveLength(2);
      const dbProof = await fixture.sql().query<{version:number;provider_id:string}>('select version,provider_id from public.wpn_disclosure_draft_versions where account_id=$1',[account]);
      expect(dbProof.rows).toEqual([{version:1,provider_id:provision.providerId}]);

    } finally { await fixture.close(); }
  }, 90000);
});
