'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { PROVIDER_TYPE_REGISTRY, PROVIDER_TYPES, type ProviderType } from '@/whatsmedi/provider-experience/provider-type-registry';
import { readPublicProviderEntry } from '@/whatsmedi/provider-experience/public-provider-entry';

const providerSpaceNameLabels: Partial<Record<ProviderType, string>> = {
  DOCTOR: 'Practice Name',
  CLINIC: 'Clinic Name',
  PHARMACY: 'Pharmacy Name',
  DIAGNOSTIC_LAB: 'Laboratory Name',
  HOSPITAL: 'Hospital Name',
};

function providerSpaceNameLabel(providerType: ProviderType) {
  return (
    providerSpaceNameLabels[providerType] ??
    `${PROVIDER_TYPE_REGISTRY[providerType].operatingUnit} Name`
  );
}

export function ProviderOnboarding({ initialProviderType }: { initialProviderType?: ProviderType }) {
  const router = useRouter();
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [providerType, setProviderType] = useState<ProviderType>(initialProviderType ?? 'DOCTOR');
  useEffect(() => {
    // A public referral can only preselect a category. The authenticated
    // provider must still submit it through the existing server validation.
    const entry = readPublicProviderEntry();
    if (entry) setProviderType(entry.providerType);
  }, []);
  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const values = new FormData(event.currentTarget),
      phone = String(values.get('phone')),
      token = String(values.get('token') ?? '');
    try {
      const auth = createClient().auth;
      const result = token
        ? await auth.verifyOtp({ phone, token, type: 'phone_change' })
        : await auth.updateUser({ phone });
      if (result.error) throw result.error;
      setStatus(
        token
          ? 'Mobile verified. You can create your WhatsMedi Digital Space.'
          : 'Verification code requested. Enter the code you receive.'
      );
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : 'Verification unavailable'
      );
    } finally {
      setBusy(false);
    }
  }
  async function provision(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const values = new FormData(event.currentTarget);
    const payload = {
      ...Object.fromEntries(values), action: 'begin', providerType, channel: 'web',
      credentialReferences: Object.fromEntries(PROVIDER_TYPE_REGISTRY[providerType].credentials.map((credential) => [credential, String(values.get(`credential.${credential}`) ?? '')])),
    };
    try {
      const response = await fetch('/api/provider/activation', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `provider-activation-${crypto.randomUUID()}`,
        },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error?.message ?? 'Activation failed');
      setStatus('Private provider presence created. Credentials are pending independent review.');
      router.refresh();
    } catch (error) {
      setStatus(
        error instanceof Error ? error.message : 'Activation unavailable'
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-6 rounded-2xl border bg-white p-6 text-slate-900">
      <h2 className="text-xl font-semibold">Create Your WhatsMedi Digital Space</h2>
      <p>
        Your identity. Your brand. Your customers. Create your own digital space with WhatsMedi™.
      </p>
      <form onSubmit={verify} className="grid gap-3 sm:grid-cols-3">
        <label>
          Mobile number
          <input
            className="block w-full rounded border p-2"
            name="phone"
            type="tel"
            placeholder="+91…"
            required
          />
        </label>
        <label>
          Verification code
          <input
            className="block w-full rounded border p-2"
            name="token"
            autoComplete="one-time-code"
          />
        </label>
        <button
          disabled={busy}
          className="self-end rounded bg-slate-900 p-2 text-white"
        >
          Request code / verify
        </button>
      </form>
      <form onSubmit={provision} className="grid gap-3 sm:grid-cols-2">
        {[
          ['displayName', 'Your name'],
          ['organisationName', 'Organisation name'],
          ['clinicName', providerSpaceNameLabel(providerType)],
        ].map(([name, label]) => (
          <label key={name}>
            {label}
            <input
              name={name}
              className="block w-full rounded border p-2"
              required
            />
          </label>
        ))}
        <label>
          Provider type
          <select
            className="block w-full rounded border p-2"
            name="providerType"
            value={providerType}
            onChange={(event) => setProviderType(event.target.value as ProviderType)}
          >
            {PROVIDER_TYPES.map((type) => (
              <option key={type} value={type}>{PROVIDER_TYPE_REGISTRY[type].label}</option>
            ))}
          </select>
        </label>
        {PROVIDER_TYPE_REGISTRY[providerType].credentials.map((credential) => (
          <label key={credential}>
            {credential.replaceAll('_', ' ')} reference
            <input name={`credential.${credential}`} className="block w-full rounded border p-2" required />
          </label>
        ))}
        <button disabled={busy} className="rounded bg-teal-700 p-3 text-white">
          Create My Digital Space
        </button>
      </form>
      <p role="status">{status}</p>
    </section>
  );
}
