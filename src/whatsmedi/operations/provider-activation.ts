import type { SupabaseClient } from '@supabase/supabase-js';
import { PROVIDER_TYPE_REGISTRY, type ProviderType } from '@/whatsmedi/provider-experience/provider-type-registry';
import { providerSignupCommand, signupProvider, type ProviderSignupInput } from './provider-signup';
import { OperationalError, type Operator } from './service';
import { validateFile } from '@/whatsmedi/pharmacy/programme';
import { randomUUID } from 'node:crypto';
import type { ProviderCredentialStorage } from './provider-credential-storage';

type CredentialReferences = Partial<Record<(typeof PROVIDER_TYPE_REGISTRY)[ProviderType]['credentials'][number], string>>;

export async function beginProviderActivation(db: SupabaseClient, actor: Operator, key: string, input: ProviderSignupInput & { credentialReferences: CredentialReferences }) {
  const command = providerSignupCommand(input);
  const type = command.providerType as ProviderType;
  const required = PROVIDER_TYPE_REGISTRY[type].credentials;
  const credentialReferences = input.credentialReferences;
  if (
    !credentialReferences ||
    typeof credentialReferences !== 'object' ||
    Array.isArray(credentialReferences)
  ) {
    throw new OperationalError('Credential references required', '22023');
  }
  for (const credential of required) {
    if (typeof credentialReferences[credential] !== 'string' || !credentialReferences[credential]?.trim()) {
      throw new OperationalError(`${credential} reference required`, '22023');
    }
  }
  const provision = await signupProvider(db, actor, `${key}:provision`, command);
  const providerId = provision.providerId;
  const path = `/provider/${providerId}`;
  const { data, error } = await db.rpc('whatsmedi_provider_activation', { p_account: actor.accountId, p_actor: actor.userId, p_provider: providerId, p_type: type, p_credentials: required.map((credential) => ({ type: credential, reference: credentialReferences[credential]!.trim() })), p_paused: null });
  if (error) throw new OperationalError(error.message, error.code);
  return { ...provision, providerType: type, ...data, privatePresencePath: data.privatePresencePath ?? path };
}

export async function setProviderPaused(db: SupabaseClient, actor: Operator, paused: boolean) {
  const provider = await db.from('whatsmedi_providers').select('id').eq('account_id', actor.accountId).eq('user_id', actor.userId).single();
  if (provider.error || !provider.data) throw new OperationalError('Owned provider required', '42501');
  const { data, error } = await db.rpc('whatsmedi_provider_activation', { p_account: actor.accountId, p_actor: actor.userId, p_provider: provider.data.id, p_type: '', p_credentials: [], p_paused: paused });
  if (error) throw new OperationalError(error.message, error.code);
  return data;
}

/** Account-scoped status projection for the existing provider workspace. */
export async function providerActivationStatus(db: SupabaseClient, actor: Operator) {
  const provider = await db.from('whatsmedi_providers').select('id').eq('account_id', actor.accountId).eq('user_id', actor.userId).single();
  if (provider.error || !provider.data) throw new OperationalError('Owned provider required', '42501');
  const profile = await db.from('whatsmedi_provider_activation_profiles').select('provider_id,provider_type,private_presence_path,lifecycle_state,verification_status,public_listing_enabled,regulated_services_enabled').eq('account_id', actor.accountId).eq('provider_id', provider.data.id).single();
  if (profile.error || !profile.data) throw new OperationalError('Activation profile required', '42501');
  const credentials = await db.from('whatsmedi_provider_credentials').select('credential_type,status,review_status,submitted_at,verified_at').eq('account_id', actor.accountId).eq('provider_id', profile.data.provider_id);
  if (credentials.error) throw new OperationalError(credentials.error.message, credentials.error.code ?? '22000');
  const documents = await db.from('whatsmedi_provider_credential_documents').select('id,credential_type,status,submitted_at,reviewed_at,reviewer_reason').eq('account_id', actor.accountId).eq('provider_id', profile.data.provider_id);
  if (documents.error) throw new OperationalError(documents.error.message, documents.error.code ?? '22000');
  return { ...profile.data, credentials: credentials.data ?? [], documents: documents.data ?? [] };
}

/** Explicit reviewer decision; credential approval alone never verifies a provider. */
export async function decideProviderVerification(db: SupabaseClient, actor: Operator, providerId: string, decision: 'verify' | 'suspend', reason: string) {
  if (!['owner', 'admin'].includes(actor.role)) throw new OperationalError('Qualified reviewer required', '42501');
  const profile = await db.from('whatsmedi_provider_activation_profiles').select('provider_type').eq('account_id', actor.accountId).eq('provider_id', providerId).single();
  if (profile.error || !profile.data) throw new OperationalError('Provider outside account', '42501');
  const providerType = profile.data.provider_type as ProviderType;
  const required = PROVIDER_TYPE_REGISTRY[providerType]?.credentials;
  if (!required?.length) throw new OperationalError('Required credentials contract unavailable', '22023');
  const { data, error } = await db.rpc('whatsmedi_provider_verification_decide', { p_account: actor.accountId, p_actor: actor.userId, p_provider: providerId, p_required_credentials: required, p_decision: decision, p_reason: reason });
  if (error) throw new OperationalError(error.message, error.code);
  return data;
}

async function credentialUploadContext(db: SupabaseClient, actor: Operator, credentialType: string, bytes: Uint8Array, mime: string) {
  const sha256 = validateFile(bytes, mime);
  const provider = await db.from('whatsmedi_providers').select('id').eq('account_id', actor.accountId).eq('user_id', actor.userId).single();
  if (provider.error || !provider.data) throw new OperationalError('Owned provider required', '42501');
  const profile = await db.from('whatsmedi_provider_activation_profiles').select('provider_type').eq('account_id', actor.accountId).eq('provider_id', provider.data.id).single();
  if (profile.error || !profile.data) throw new OperationalError('Activation profile required', '42501');
  const providerType = profile.data.provider_type as ProviderType;
  if (!PROVIDER_TYPE_REGISTRY[providerType]?.credentials.includes(credentialType as never))
    throw new OperationalError('Credential type is not required for this provider category', '22023');
  const storageKey = `provider-credentials/${actor.accountId}/${provider.data.id}/${randomUUID()}`;
  return { sha256, providerId: provider.data.id, storageKey };
}

async function registerCredentialMetadata(db: SupabaseClient, actor: Operator, credentialType: string, bytes: Uint8Array, mime: string, context: Awaited<ReturnType<typeof credentialUploadContext>>) {
  const { data, error } = await db.rpc('whatsmedi_provider_credential_register', { p_account: actor.accountId, p_actor: actor.userId, p_provider: context.providerId, p_type: credentialType, p_key: context.storageKey, p_mime: mime, p_bytes: bytes.length, p_sha256: context.sha256 });
  if (error) throw new OperationalError(error.message, error.code);
  return data;
}

/** Metadata-only registration is retained for isolated migration-contract testing. */
export async function registerCredentialDocument(db: SupabaseClient, actor: Operator, credentialType: string, bytes: Uint8Array, mime: string) {
  const context = await credentialUploadContext(db, actor, credentialType, bytes, mime);
  return registerCredentialMetadata(db, actor, credentialType, bytes, mime, context);
}

/** Uploads to private storage first, and compensates by deleting the object if metadata registration fails. */
export async function uploadCredentialDocument(db: SupabaseClient, actor: Operator, credentialType: string, bytes: Uint8Array, mime: string, storage: ProviderCredentialStorage) {
  const context = await credentialUploadContext(db, actor, credentialType, bytes, mime);
  await storage.upload(context.storageKey, bytes, mime);
  try {
    return await registerCredentialMetadata(db, actor, credentialType, bytes, mime, context);
  } catch (error) {
    await storage.remove(context.storageKey).catch(() => undefined);
    throw error;
  }
}

export async function credentialDocumentAccess(db: SupabaseClient, actor: Operator, documentId: string, reviewer = false) {
  const document = await db.from('whatsmedi_provider_credential_documents').select('id,provider_id,storage_key,mime,submitted_by').eq('account_id', actor.accountId).eq('id', documentId).single();
  if (document.error || !document.data) throw new OperationalError('Credential document outside account', '42501');
  if (reviewer) {
    if (!['owner', 'admin'].includes(actor.role) || document.data.submitted_by === actor.userId)
      throw new OperationalError('Qualified independent reviewer required', '42501');
  } else if (document.data.submitted_by !== actor.userId) {
    throw new OperationalError('Credential document access denied', '42501');
  }
  return document.data;
}

/** Metadata-only queue; private object bytes require a separate reviewer-only stream request. */
export async function reviewerCredentialQueue(db: SupabaseClient, actor: Operator) {
  if (!['owner', 'admin'].includes(actor.role))
    throw new OperationalError('Qualified reviewer required', '42501');
  const documents = await db.from('whatsmedi_provider_credential_documents').select('id,provider_id,credential_type,status,submitted_at,submitted_by,reviewer_reason').eq('account_id', actor.accountId).eq('status', 'pending_review');
  if (documents.error) throw new OperationalError(documents.error.message, documents.error.code ?? '22000');
  return (documents.data ?? []).filter((document) => document.submitted_by !== actor.userId);
}

export async function reviewCredentialDocument(db: SupabaseClient, actor: Operator, documentId: string, decision: 'approve' | 'reject' | 'request_correction', reason: string) {
  const { data, error } = await db.rpc('whatsmedi_provider_credential_review', { p_account: actor.accountId, p_actor: actor.userId, p_document: documentId, p_decision: decision, p_reason: reason });
  if (error) throw new OperationalError(error.message, error.code);
  return data;
}

export async function independentVerificationQueue(db: SupabaseClient, actor: Operator) {
  if (!['owner','admin'].includes(actor.role)) throw new OperationalError('Qualified reviewer required','42501')
  const [profiles, providers, documents] = await Promise.all([
    db.from('whatsmedi_provider_activation_profiles').select('provider_id,provider_type,verification_status,lifecycle_state').eq('account_id',actor.accountId),
    db.from('whatsmedi_providers').select('id,verification_expires_at').eq('account_id',actor.accountId).neq('user_id',actor.userId),
    db.from('whatsmedi_provider_credential_documents').select('provider_id,credential_type').eq('account_id',actor.accountId).eq('status','approved'),
  ])
  for (const result of [profiles,providers,documents]) {
    if (result.error || !result.data || result.data.length >= 1000)
      throw new OperationalError('Complete provider review information unavailable','P0001')
  }
  return (profiles.data ?? []).flatMap(profile => {
    const provider = providers.data?.find(row => row.id === profile.provider_id)
    const definition = PROVIDER_TYPE_REGISTRY[profile.provider_type as ProviderType]
    if (!provider || !definition?.credentials?.length) return []
    const approved = new Set(documents.data?.filter(row=>row.provider_id===provider.id).map(row=>row.credential_type))
    const required: readonly string[] = definition.credentials
    return [{
      id:provider.id, label:definition.label, status:profile.verification_status,
      paused:profile.lifecycle_state==='paused', expires:provider.verification_expires_at,
      missing:required.filter(key=>!approved.has(key)),
      approved:required.filter(key=>approved.has(key)),
    }]
  })
}
