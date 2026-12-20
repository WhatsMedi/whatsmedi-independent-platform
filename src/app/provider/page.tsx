import Link from 'next/link';
import { ProviderCredentialReviewQueue } from '@/components/pharmacy/provider-credential-review-queue';
import { requireAuthorizedProvider } from '@/whatsmedi/provider-experience/page-auth';
import {
  resolveProviderExperience,
  valueLedger,
} from '@/whatsmedi/provider-experience/service';
import { composeDashboard } from '@/whatsmedi/provider-experience/composer';
import { ProviderDashboard } from './dashboard-view';
import { ProviderOnboarding } from './onboarding';
import { ProviderCredentialManager } from './credential-manager';
import { CareCircleManager } from './carecircle-manager';
import { CareEpisodeDemo } from './care-episode-demo';
import { OperationalError } from '@/whatsmedi/operations/service';
import { publicProviderEntryFromValues } from '@/whatsmedi/provider-experience/public-provider-entry';
export default async function ProviderPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; providerType?: string; source?: string }>;
}) {
  const { db, authorization } = await requireAuthorizedProvider();
  const careEpisodeDemoEnabled =
    process.env.NODE_ENV !== 'production' &&
    process.env.WHATSMEDI_ENABLE_CARE_EPISODE_DEMO === 'true';
  const query = await searchParams;
  const publicEntry = publicProviderEntryFromValues(query);
  let context: Awaited<ReturnType<typeof resolveProviderExperience>> | null = null;
  let ledger: Awaited<ReturnType<typeof valueLedger>> | null = null;
  let showOnboarding = false;
  try {
    context = await resolveProviderExperience(db, authorization);
    ledger = context.permissions.includes('value:read')
      ? await valueLedger(db, authorization, query.period ?? '7d')
      : null;
  } catch (error) {
    if (
      error instanceof OperationalError &&
      error.message === 'workspace_not_provisioned' &&
      authorization.role === 'owner'
    )
      showOnboarding = true;
    else throw error;
  }
  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto max-w-6xl space-y-6 px-5 py-8">
        {['owner', 'admin'].includes(authorization.role) && (
          <details className="rounded-2xl border bg-white p-6">
            <summary className="cursor-pointer font-semibold text-teal-800">Review provider credentials</summary>
            <ProviderCredentialReviewQueue />
          </details>
        )}
        {context ? (
          <>
            <ProviderDashboard context={context} dashboard={composeDashboard(context, ledger)} />
            <ProviderCredentialManager />
            {context.providerType === 'PHARMACY' && context.providerId && authorization.role === 'owner' ? (
              <section className="rounded-2xl border bg-white p-6" aria-label="Pharmacy digital readiness">
                <h2 className="text-xl font-semibold">WhatsMedi Pharmacy One™</h2>
                <p className="mt-2 text-sm text-slate-600">Continue to your private pharmacy workspace for digital readiness. Credential review and public website approval are separate.</p>
                <Link href="/pharmacy/partner" className="mt-4 inline-block rounded-xl bg-teal-700 px-4 py-2 font-semibold text-white">Open Pharmacy One</Link>
                <Link href="/pharmacy/partner/requests" className="ml-3 mt-4 inline-block rounded-xl border px-4 py-2 font-semibold text-teal-800">Medicine enquiries</Link>
              </section>
            ) : null}
            <CareCircleManager />
            {careEpisodeDemoEnabled ? <CareEpisodeDemo /> : null}
          </>
        ) : showOnboarding ? (
          <ProviderOnboarding initialProviderType={publicEntry?.providerType} />
        ) : (
          <p role="alert" className="rounded-xl border bg-white p-6">
            This workspace is unavailable for your current membership. Contact
            your account owner.
          </p>
        )}
      </div>
    </main>
  );
}
