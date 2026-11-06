import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PROVIDER_JOURNEYS } from '@/whatsmedi/website/public-catalog';
import { providerEditorial } from '@/whatsmedi/website/editorial-content';
import { PreviewNotice, PublicPage } from '@/whatsmedi/website/public-site';
import { PharmacyProviderPage } from '@/whatsmedi/website/pharmacy-provider-page';
import { PhlebGoProviderPage } from '@/whatsmedi/website/phlebgo-provider-page';
import { publicCategoryOnboardingHref } from '@/whatsmedi/provider-experience/public-provider-entry';
import { buildWhatsAppHandoff } from '@/whatsmedi/messaging/whatsapp-handoff';
import { FoundingProviderOffer } from '@/whatsmedi/website/founding-provider-offer';
import { PROVIDER_CATEGORY_SPO_CONTRACTS } from '@/whatsmedi/website/structure-process-outcome';
import { universalProviderProfile } from '@/whatsmedi/provider-experience/universal-provider-platform';
const legacyCombinedRoute = ['dental-optical-specialty-care', 'Dental, Optical & Specialty Care'] as const;
const find = (slug: string) =>
  PROVIDER_JOURNEYS.find((item) => item[0] === slug) ??
  (slug === legacyCombinedRoute[0] ? legacyCombinedRoute : undefined);
export const dynamicParams = false;
export function generateStaticParams() {
  return [...PROVIDER_JOURNEYS.map(([category]) => ({ category })), { category: legacyCombinedRoute[0] }];
}
export async function generateMetadata({
  params,
}: {
  params: Promise<{ category: string }>;
}): Promise<Metadata> {
  const item = find((await params).category);
  return {
    title: item ? `${item[1]} | WhatsMedi™` : 'WhatsMedi',
    robots: { index: false, follow: false },
  };
}
export default async function Page({
  params,
}: {
  params: Promise<{ category: string }>;
}) {
  const slug = (await params).category;
  const item = find(slug);
  if (!item) notFound();
  if (slug === 'pharmacies') return <PharmacyProviderPage />;
  if (slug === 'phlebotomists') return <PhlebGoProviderPage />;
  const content = providerEditorial[slug];
  if (!content) notFound();
  const workflowContract = PROVIDER_CATEGORY_SPO_CONTRACTS.find((entry) => entry.route === `/providers/${slug}`);
  if (!workflowContract) notFound();
  const platformProfile = universalProviderProfile(slug);
  if (!platformProfile) notFound();
  return (
    <PublicPage
      eyebrow="Provider category · local review draft"
      title={item[1]}
      summary={content.purpose}
    >
      <div className="grid gap-5 md:grid-cols-3">
        <article className="rounded-2xl border p-6">
          <h2 className="font-semibold">Who this supports</h2>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            {content.audience}
          </p>
        </article>
        <article className="rounded-2xl border p-6">
          <h2 className="font-semibold">Responsible approach</h2>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            {content.purpose}
          </p>
        </article>
        <article className="rounded-2xl border p-6">
          <h2 className="font-semibold">Availability</h2>
          <p className="mt-3 text-sm leading-6 text-slate-600">
            {content.availability}
          </p>
        </article>
      </div>
      <section className="mt-8 rounded-2xl border border-slate-200 p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-teal-700">Structure → function → process → outcome</p>
        <h2 className="mt-2 text-xl font-semibold">A governed provider path</h2>
        <p className="mt-3 text-sm leading-6 text-slate-600">{workflowContract.capability}</p>
        <ol className="mt-4 grid gap-3 text-sm leading-6 text-slate-600 md:grid-cols-3">
          {workflowContract.process.map((step, index) => (
            <li key={step}>
              <span className="mr-2 font-medium text-teal-700">
                {index + 1}.
              </span>
              {step}
            </li>
          ))}
        </ol>
        <dl className="mt-5 grid gap-3 border-t border-slate-100 pt-5 text-sm sm:grid-cols-3">
          <div><dt className="font-semibold text-slate-900">Status</dt><dd className="mt-1 text-slate-600">{workflowContract.status}</dd></div>
          <div><dt className="font-semibold text-slate-900">Outcome</dt><dd className="mt-1 text-slate-600">{workflowContract.outcome}</dd></div>
          <div><dt className="font-semibold text-slate-900">Evidence</dt><dd className="mt-1 text-slate-600">{workflowContract.evidence}</dd></div>
        </dl>
      </section>
      <section className="mt-8 rounded-2xl border border-slate-200 bg-slate-50 p-6" aria-labelledby="provider-platform-lifecycle">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-teal-700">Structure → function → process → outcome → evidence → next action</p>
        <h2 id="provider-platform-lifecycle" className="mt-2 text-xl font-semibold">How this provider space works</h2>
        <p className="mt-3 text-sm leading-6 text-slate-600">{platformProfile.structure.join(' · ')}</p>
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <div>
            <h3 className="font-semibold text-slate-900">Governed lifecycle</h3>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm leading-6 text-slate-600">
              {platformProfile.lifecycle.map((stage) => <li key={stage.stage}><span className="font-medium text-slate-900">{stage.stage}.</span> {stage.action}<span className="block text-slate-500">Outcome: {stage.result}</span></li>)}
            </ol>
          </div>
          <div>
            <h3 className="font-semibold text-slate-900">Function and outcome</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-slate-600">
              {platformProfile.outcomes.map((outcome) => <li key={outcome}>{outcome}</li>)}
            </ul>
          </div>
          <div>
            <h3 className="font-semibold text-slate-900">Evidence</h3>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-slate-600">
              {platformProfile.evidence.map((evidence) => <li key={evidence}>{evidence}</li>)}
            </ul>
          </div>
          <div>
            <h3 className="font-semibold text-slate-900">Next action and continuity</h3>
            <p className="mt-2 text-sm leading-6 text-slate-600">{platformProfile.conversion.join(' · ')}</p>
            <p className="mt-2 text-sm leading-6 text-slate-600">{platformProfile.continuity.join(' · ')}</p>
          </div>
        </div>
        <div className="mt-5 grid gap-5 border-t border-slate-200 pt-5 md:grid-cols-2">
          <div><h3 className="font-semibold text-slate-900">Regulated scope and roles</h3><p className="mt-2 text-sm leading-6 text-slate-600">{platformProfile.regulatedScope}</p><p className="mt-2 text-sm leading-6 text-slate-600">Approved roles: {platformProfile.approvedRoles.join(' · ')}</p></div>
          <div><h3 className="font-semibold text-slate-900">Available and planned</h3><p className="mt-2 text-sm leading-6 text-slate-600">Available: {platformProfile.availableCapabilities.join(' · ')}</p><p className="mt-2 text-sm leading-6 text-slate-600">Planned: {platformProfile.plannedCapabilities.join(' · ')}</p></div>
          <div><h3 className="font-semibold text-slate-900">AI and trust boundary</h3><p className="mt-2 text-sm leading-6 text-slate-600">{platformProfile.aiPolicy}</p><p className="mt-2 text-sm leading-6 text-slate-600">{platformProfile.trustBoundaries.join(' · ')}</p></div>
          <div><h3 className="font-semibold text-slate-900">Audit and integrations</h3><p className="mt-2 text-sm leading-6 text-slate-600">Audit: {platformProfile.auditEvents.join(' · ')}</p><p className="mt-2 text-sm leading-6 text-slate-600">Integrations: {platformProfile.integrations.join(' · ')}</p></div>
        </div>
        <p className="mt-5 border-t border-slate-200 pt-4 text-sm font-medium text-slate-700">Lifecycle descriptions are not permissions. {platformProfile.state === 'AVAILABLE_IN_CONTRACT' ? 'Activation and each capability remain server-authorized.' : 'Restricted preview; privileged provider operations are not enabled.'}</p>
      </section>
      <FoundingProviderOffer categoryLabel={item[1]} />
      <div className="mt-8 flex flex-wrap gap-3">
        <a
          href={buildWhatsAppHandoff('provider', `Hello WhatsMedi, I would like to start ${item[1]} provider onboarding. Please share the approved one-question-at-a-time WhatsApp path.`)}
          target="_blank"
          rel="noreferrer"
          aria-label={`Start ${item[1]} onboarding on WhatsApp`}
          className="inline-flex rounded-xl bg-[#25D366] px-4 py-2 text-sm font-semibold text-slate-950"
        >
          Start on WhatsApp
        </a>
        <Link
          href={publicCategoryOnboardingHref('', slug)}
          className="inline-flex items-center text-sm font-semibold text-teal-700"
        >
          Continue with secure web →
        </Link>
      </div>
      <PreviewNotice />
    </PublicPage>
  );
}
