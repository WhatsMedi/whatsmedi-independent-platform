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
