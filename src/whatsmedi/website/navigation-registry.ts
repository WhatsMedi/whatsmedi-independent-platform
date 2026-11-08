import { AI_PLATFORM_DEVELOPER_SECTIONS, HEALTHCARE_SOLUTIONS, PROVIDER_JOURNEYS } from './public-catalog';
export type PublicNavigationItem = { label: string; href: string; sectionHeading?: boolean };
export const PUBLIC_NAVIGATION: { label: string; items: PublicNavigationItem[] }[] = [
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
      { label: 'How it works', href: '/how-it-works' },
      { label: 'Seeker plans', href: '/pricing#seekers' },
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
      { label: 'Self-service activation', href: '/signup?role=provider' },
      { label: 'Provider plans', href: '/pricing#providers' },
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
      { label: 'Research & Evaluations', href: '/explore/research' },
      { label: 'Customer Stories', href: '/explore/stories' },
      { label: 'News', href: '/explore/news' },
      { label: 'Release Notes', href: '/explore/release' },
      { label: 'Help', href: '/help' },
      { label: 'Service availability', href: '/status' },
      { label: 'Trust, Safety & Privacy', href: '/trust' },
      { label: 'Company', href: '/about' },
      { label: 'Healthcare on WhatsApp', href: '/whatsapp' },
      { label: 'Site map', href: '/site-map' },
    ],
  },
];
