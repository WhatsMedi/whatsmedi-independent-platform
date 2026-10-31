import Link from 'next/link';
import { requireAuthorizedProvider } from '@/whatsmedi/provider-experience/page-auth';
import { resolveProviderExperience } from '@/whatsmedi/provider-experience/service';
import { providerInbox } from '@/whatsmedi/carenetwork/service';
import { RequestInbox } from './request-inbox';
export default async function Page() {
  const { db, authorization } = await requireAuthorizedProvider();
  const context = await resolveProviderExperience(db, authorization);
  const requests = context.providerId
    ? await providerInbox(db, authorization, context.providerId)
    : [];
  return (
    <main className="mx-auto max-w-4xl space-y-6 p-8">
      <Link href="/provider">Provider portal</Link>
      <h1 className="text-2xl font-semibold">Appointment requests</h1>
      <p>
        Review requests assigned to you. Acceptance confirms the appointment; it
        does not record completed care.
      </p>
      {!context.providerId ? (
        <p>A current provider identity is required.</p>
      ) : (
        <RequestInbox requests={requests} />
      )}
    </main>
  );
}
