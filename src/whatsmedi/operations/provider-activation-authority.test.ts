import { describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Operator } from './service';
import {
  beginProviderActivation, setProviderPaused, providerActivationStatus,
  decideProviderVerification, registerCredentialDocument, uploadCredentialDocument,
  credentialDocumentAccess, reviewerCredentialQueue, reviewCredentialDocument,
} from './provider-activation';

/** An object with a plausible owner role is not a server-issued authority. */
const forged = {
  accountId: '00000000-0000-4000-8000-000000000001',
  userId: '00000000-0000-4000-8000-000000000002',
  role: 'owner',
} as Operator;
const resourceId = '00000000-0000-4000-8000-000000000003';
const bytes = new Uint8Array([37,80,68,70,45,49]);

describe('provider activation and compliance authority boundary', () => {
  it('rejects forged actor objects before database or storage access in every entry point', async () => {
    const from = vi.fn();
    const rpc = vi.fn();
    const db = { from, rpc } as unknown as SupabaseClient;
    const storage = {
      upload: vi.fn(async () => undefined),
      download: vi.fn(async () => bytes),
      remove: vi.fn(async () => undefined),
    };
    const operations = [
      () => beginProviderActivation(db, forged, 'synthetic-activation', {
        displayName: 'Synthetic pharmacy owner', organisationName: 'Synthetic pharmacy',
        clinicName: 'Synthetic pharmacy', providerType: 'PHARMACY', channel: 'web',
        credentialReferences: { drug_licence: 'fixture:licence', pharmacist_registration: 'fixture:registration' },
      }),
      () => setProviderPaused(db, forged, true),
      () => providerActivationStatus(db, forged),
      () => decideProviderVerification(db, forged, resourceId, 'verify', 'Synthetic review'),
      () => registerCredentialDocument(db, forged, 'drug_licence', bytes, 'application/pdf'),
      () => uploadCredentialDocument(db, forged, 'drug_licence', bytes, 'application/pdf', storage),
      () => credentialDocumentAccess(db, forged, resourceId, true),
      () => reviewerCredentialQueue(db, forged),
      () => reviewCredentialDocument(db, forged, resourceId, 'approve', 'Synthetic review'),
    ];
    for (const operation of operations) {
      await expect(operation()).rejects.toMatchObject({
        code: '42501', message: 'Application authorization required',
      });
    }
    expect(from).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
    expect(storage.upload).not.toHaveBeenCalled();
    expect(storage.download).not.toHaveBeenCalled();
    expect(storage.remove).not.toHaveBeenCalled();
  });
});
