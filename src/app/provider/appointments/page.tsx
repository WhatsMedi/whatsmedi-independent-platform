import Link from 'next/link';
import { requireAuthorizedProvider } from '@/whatsmedi/provider-experience/page-auth';
import { resolveProviderExperience } from '@/whatsmedi/provider-experience/service';
import { countProviderInbox, readProviderInbox } from '@/whatsmedi/provider-experience/provider-inbox';
import { ProviderInboxSummary } from './provider-inbox-summary';
import { RequestInbox } from './request-inbox';
import { providerInbox } from '@/whatsmedi/carenetwork/service';
export default async function Page() {
  const { db, authorization } = await requireAuthorizedProvider();
  const context = await resolveProviderExperience(db, authorization);
  const unifiedRead = context.providerId
    ? await readProviderInbox(db, authorization, context.providerId)
    : { items: [], sources: [], partial: false };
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
        <>
          <RequestInbox requests={requests} />
          <ProviderInboxSummary items={unifiedRead.items} partial={unifiedRead.partial} />
          <p className="text-xs text-slate-600">{countProviderInbox(unifiedRead.items).totalActionable} actionable items · {countProviderInbox(unifiedRead.items).followUpDue} follow-ups due</p>
        </>
      )}
    </main>
  );
}
