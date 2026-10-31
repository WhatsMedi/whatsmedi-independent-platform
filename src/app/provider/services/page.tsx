import Link from 'next/link';
import { requireAuthorizedProvider } from '@/whatsmedi/provider-experience/page-auth';
import { resolveProviderExperience } from '@/whatsmedi/provider-experience/service';
import { ServiceForm } from './service-form';
export default async function ServicesPage() {
  const { db, authorization } = await requireAuthorizedProvider(),
    context = await resolveProviderExperience(db, authorization);
  if (!context.permissions.includes('settings:write'))
    return (
      <main className="p-8">
        Service configuration requires an account administrator.
      </main>
    );
  const [
    { data: membership, error: memberError },
    { data: services, error: serviceError },
  ] = await Promise.all([
    db
      .from('whatsmedi_provider_clinics')
      .select('clinic_id')
      .eq('account_id', authorization.accountId)
      .eq(
        'provider_id',
        context.providerId ?? '00000000-0000-0000-0000-000000000000'
      )
      .eq('role', 'owner')
      .maybeSingle(),
    db
      .from('whatsmedi_services')
      .select('id,name,active')
      .eq('account_id', authorization.accountId),
  ]);
  if (memberError || serviceError)
    throw new Error('Service configuration unavailable');
  return (
    <main className="mx-auto max-w-3xl space-y-5 p-6">
      <Link href="/provider">← WhatsMedi One</Link>
      <h1 className="text-3xl font-semibold">Clinic services</h1>
      <p>
        Configure services available for patient coordination. Professional
        verification and external fulfilment remain separate.
      </p>
      {context.providerId && membership && (
        <ServiceForm
          providerId={context.providerId}
          clinicId={membership.clinic_id}
        />
      )}
      <ul>
        {services?.map((s) => (
          <li className="mt-3 rounded border p-3" key={s.id}>
            {s.name} · {s.active ? 'Active' : 'Inactive'}
          </li>
        ))}
      </ul>
    </main>
  );
}
