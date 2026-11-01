import Link from "next/link";

import {
  CORE_PRODUCT_DETAILS,
  SHARED_INTELLIGENCE,
  PROVIDER_JOURNEYS,
  SEEKER_JOURNEYS,
  byFamily,
  families,
  HEALTHCARE_SOLUTIONS,
  AI_PLATFORM_DEVELOPER_SECTIONS,
  type WebsiteFamily,
} from "@/whatsmedi/website/public-catalog";

type FooterLink = { label: string; href: string; external?: boolean; sectionHeading?: boolean };

const familyRoutes: Record<WebsiteFamily, string> = {
  products: "/products",
  seekers: "/seekers",
  providers: "/providers",
  solutions: "/solutions",
  "ai-platform": "/ai-platform",
  resources: "/resources",
  trust: "/trust",
  company: "/about",
};

function uniqueLinks(links: FooterLink[]) {
  const seen = new Set<string>();
  return links.filter((link) => {
    const identity = `${link.label}\u0000${link.href}`;
    if (seen.has(identity)) return false;
    seen.add(identity);
    return true;
  });
}

export function PublicFooter() {
  const dentalOpticalSpecialtyRoute = "/providers/dental-optical-specialty-care";
  const baseProviderLinks = PROVIDER_JOURNEYS
    .filter(([slug]) => slug !== "dental-optical-specialty-care")
    .map(([slug, label]) => ({ label, href: `/providers/${slug}` }));

  // The three labels share the approved combined taxonomy route. Separate pages
  // have not been approved, so the footer does not imply separate destinations.
  const providerLinks = [
    ...baseProviderLinks,
    { label: "Dental", href: dentalOpticalSpecialtyRoute },
    { label: "Optical", href: dentalOpticalSpecialtyRoute },
    { label: "Specialty Care", href: dentalOpticalSpecialtyRoute },
  ];

  const groups: Array<[string, FooterLink[]]> = [
    ["Products", CORE_PRODUCT_DETAILS.map(([slug, label]) => ({ label, href: `/products/${slug}` }))],
    ["Powered by MedCareGPT™", SHARED_INTELLIGENCE.map(([slug]) => ({ label: "MedCareGPT™", href: `/products/${slug}` }))],
    ["For Seekers", SEEKER_JOURNEYS.map(([slug, label]) => ({ label, href: `/seekers/${slug}` }))],
    ["For Providers", providerLinks],
    ["Healthcare Solutions", [
      { label: "All Healthcare Solutions", href: "/solutions" },
      ...HEALTHCARE_SOLUTIONS.map((solution) => ({ label: solution.title, href: solution.href })),
    ]],
    ...(["ai-platform", "resources", "trust", "company"] as WebsiteFamily[]).map(
      (family): [string, FooterLink[]] => [
        families[family].title,
        [
          ...(family === "ai-platform"
            ? AI_PLATFORM_DEVELOPER_SECTIONS.flatMap((section) => [
                { label: section.label, href: familyRoutes[family], sectionHeading: true },
                ...section.links,
              ])
            : [
                { label: families[family].title, href: familyRoutes[family] },
                ...byFamily(family)
                  .filter((item) => item.id !== "page" && item.id !== "company")
                  .map((item) => ({ label: item.title, href: `/explore/${item.id}` })),
              ]),
          ...(family === "company"
            ? [{ label: "GloJal Foundation", href: "https://www.glojal.org/", external: true }]
            : []),
        ],
      ],
    ),
  ];

  return (
    <footer className="border-t border-slate-200 bg-slate-50">
      <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:py-14">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4 lg:gap-5">
          {groups.map(([title, links]) => (
            <section
              key={title}
              aria-labelledby={`footer-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
              className="min-w-0 rounded-xl border border-slate-200 bg-white px-5 py-5"
            >
              <h2
                id={`footer-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                className="text-sm font-semibold text-slate-950"
              >
                {title}
              </h2>
              <div className="mt-4 grid gap-2.5">
                {uniqueLinks(links).map((link) =>
                  link.sectionHeading ? (
                    <p key={`${link.href}-${link.label}`} className="pt-2 text-xs font-semibold uppercase tracking-wide text-teal-700">
                      {link.label}
                    </p>
                  ) : link.external ? (
                    <a
                      key={`${link.href}-${link.label}`}
                      href={link.href}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`${link.label} (opens in a new tab)`}
                      className="block text-sm leading-5 text-slate-600 transition-colors hover:text-teal-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
                    >
                      {link.label}
                    </a>
                  ) : (
                    <Link
                      key={`${link.href}-${link.label}`}
                      href={link.href}
                      className="block text-sm leading-5 text-slate-600 transition-colors hover:text-teal-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
                    >
                      {link.label}
                    </Link>
                  ),
                )}
              </div>
            </section>
          ))}
        </div>
        <div className="mt-10 flex flex-col gap-3 border-t border-slate-200 pt-6 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
          <p>
            <strong className="text-slate-950">WhatsMedi™</strong> — The Interface of Healthcare.
          </p>
          <p>Pre-launch local review experience. Services and live clinical AI are not active.</p>
        </div>
      </div>
    </footer>
  );
}
