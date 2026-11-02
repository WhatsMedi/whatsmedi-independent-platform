'use client';
import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  AI_PLATFORM_DEVELOPER_SECTIONS,
  HEALTHCARE_SOLUTIONS,
  PROVIDER_JOURNEYS,
} from './public-catalog';
import { WHATSMEDI_BRAND_ASSETS } from './brand-assets';
type Item = { label: string; href: string; sectionHeading?: boolean };
const groups: { label: string; items: Item[] }[] = [
  {
    label: 'Products',
    items: [
      { label: 'Products overview', href: '/products' },
      { label: 'WhatsMedi Health™', href: '/products/whatsmedi-health' },
      {
        label: 'WhatsMedi Clinical Copilot™',
        href: '/products/clinical-copilot',
      },
      { label: 'WhatsMedi One™', href: '/products/whatsmedi-one' },
      {
        label: 'WhatsMedi Healthcare AI Platform™',
        href: '/products/healthcare-ai-platform',
      },
      {
        label: 'Powered by MedCareGPT™ — shared intelligence',
        href: '/products/medcaregpt',
      },
    ],
  },
  {
    label: 'Seekers',
    items: [
      { label: 'For seekers', href: '/seekers' },
      { label: 'Ask a Health Question', href: '/seekers/ask-health-question' },
      { label: 'Understand a Symptom', href: '/seekers/understand-symptom' },
      {
        label: 'Understand a Medical Report',
        href: '/seekers/understand-medical-report',
      },
      { label: 'Take a Health Check', href: '/seekers/health-check' },
      { label: 'Build Healthier Habits', href: '/seekers/healthier-habits' },
      { label: 'Manage Family Health', href: '/seekers/family-health' },
      { label: 'Find and Navigate Care', href: '/seekers/find-care' },
      { label: 'Follow Up and Stay Connected', href: '/seekers/follow-up' },
    ],
  },
  {
    label: 'Providers',
    items: [
      { label: 'For providers', href: '/providers' },
      ...PROVIDER_JOURNEYS.map(([, label, href]) => ({ label, href })),
    ],
  },
  {
    label: 'Solutions',
    items: [
      { label: 'All Healthcare Solutions', href: '/solutions' },
      ...HEALTHCARE_SOLUTIONS.map((solution) => ({
        label: solution.title,
        href: solution.href,
      })),
    ],
  },
  {
    label: 'Explore',
    items: [
      { label: 'AI Platform & Developers', href: '/ai-platform' },
      ...AI_PLATFORM_DEVELOPER_SECTIONS.flatMap((section) => [
        { label: section.label, href: '#', sectionHeading: true },
        ...section.links,
      ]),
      { label: 'Resources & Learning', href: '/resources' },
      { label: 'Trust, Safety & Privacy', href: '/trust' },
      { label: 'Company', href: '/about' },
    ],
  },
];
const renderNavigationItem = (item: Item, close: () => void) =>
  item.sectionHeading ? (
    <p
      key={`${item.href}-${item.label}`}
      className="px-3 pt-2 text-xs font-semibold tracking-wide text-teal-700 uppercase"
    >
      {item.label}
    </p>
  ) : (
    <Link
      key={`${item.href}-${item.label}`}
      href={item.href}
      onClick={close}
      className="rounded-xl px-3 py-3 text-sm text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-600"
    >
      {item.label}
    </Link>
  );
export function PublicHeader() {
  const [open, setOpen] = useState<string | null>(null),
    [mobile, setMobile] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const outside = (event: MouseEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(null);
        setMobile(false);
      }
    };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, []);
  return (
    <header
      ref={root}
      className="relative z-20 border-b border-slate-100 bg-white"
    >
      <div className="mx-auto flex h-20 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
        <Link href="/" aria-label="WhatsMedi home" className="shrink-0">
          <Image
            src={WHATSMEDI_BRAND_ASSETS.websiteLight}
            alt="WhatsMedi — Healthcare on WhatsApp"
            width={1380}
            height={893}
            priority
            className="h-12 w-[74px] max-h-[3.5rem] object-contain sm:h-14 sm:w-[87px]"
          />
        </Link>
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1 lg:flex"
        >
          {groups.map((group) => (
            <div key={group.label}>
              <button
                aria-expanded={open === group.label}
                aria-haspopup="true"
                onClick={() =>
                  setOpen(open === group.label ? null : group.label)
                }
                className="rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-600"
              >
                {group.label}
              </button>
              {open === group.label && (
                <div className="absolute top-[4.75rem] left-1/2 w-[min(42rem,calc(100vw-2rem))] -translate-x-1/2 rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
                  <p className="text-xs font-semibold tracking-wide text-teal-700 uppercase">
                    {group.label}
                  </p>
                  <div
                    className={
                      group.label === 'Providers'
                        ? 'mt-3 grid gap-2'
                        : 'mt-3 grid gap-2 sm:grid-cols-2'
                    }
                  >
                    {group.items.map((item) =>
                      renderNavigationItem(item, () => setOpen(null))
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <Link
            href="/login"
            className="hidden rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-50 sm:inline"
          >
            Log in
          </Link>
          <Link
            href="/signup"
            className="hidden rounded-lg bg-slate-950 px-3 py-2 text-sm font-medium text-white sm:inline"
          >
            Early Access
          </Link>
          <button
            onClick={() => setMobile(!mobile)}
            aria-expanded={mobile}
            aria-controls="public-mobile-nav"
            className="rounded-lg p-2 text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-teal-600 lg:hidden"
          >
            <span className="sr-only">
              {mobile ? 'Close navigation' : 'Open navigation'}
            </span>
            <span aria-hidden="true">{mobile ? '×' : '☰'}</span>
          </button>
        </div>
      </div>
      {mobile && (
        <nav
          id="public-mobile-nav"
          aria-label="Mobile navigation"
          className="border-t border-slate-100 bg-white px-5 py-5 lg:hidden"
        >
          <div className="mx-auto max-w-7xl space-y-4">
            {groups.map((group) => (
              <details
                key={group.label}
                className="rounded-xl border border-slate-200 p-3"
              >
                <summary className="cursor-pointer font-medium">
                  {group.label}
                </summary>
                <div className="mt-3 grid gap-2">
                  {group.items.map((item) =>
                    renderNavigationItem(item, () => setMobile(false))
                  )}
                </div>
              </details>
            ))}
            <div className="grid grid-cols-2 gap-3 pt-2">
              <Link
                href="/login"
                onClick={() => setMobile(false)}
                className="rounded-lg border px-3 py-3 text-center text-sm"
              >
                Log in
              </Link>
              <Link
                href="/signup"
                onClick={() => setMobile(false)}
                className="rounded-lg bg-slate-950 px-3 py-3 text-center text-sm text-white"
              >
                Early Access
              </Link>
            </div>
          </div>
        </nav>
      )}
    </header>
  );
}
