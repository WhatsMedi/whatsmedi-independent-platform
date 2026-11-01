import Link from "next/link";

import {
  CORE_PRODUCT_DETAILS,
  PROVIDER_JOURNEYS,
  SEEKER_JOURNEYS,
  byFamily,
  families,
  HEALTHCARE_SOLUTIONS,
  AI_PLATFORM_DEVELOPER_SECTIONS,
  MEDIMITRA_FOOTER_LINKS,
  type WebsiteFamily,
} from "@/whatsmedi/website/public-catalog";

type FooterLink = { label: string; href: string; external?: boolean; sectionHeading?: boolean };

/**
 * Public social destinations are intentionally kept in one small, auditable
 * configuration. These are profile links only; no platform API or tracking is
 * implied by rendering them.
 */
const SOCIAL_LINKS = [
  { label: "Instagram", href: "https://www.instagram.com/whats.medi/", mark: "instagram" },
  { label: "LinkedIn", href: "https://www.linkedin.com/company/whatsmedi/", mark: "linkedin" },
  { label: "Facebook", href: "https://www.facebook.com/whatsmedi", mark: "facebook" },
  { label: "WhatsApp Support", href: "https://wa.me/917060112112", mark: "whatsapp" },
  { label: "Share WhatsMedi on X", href: "https://twitter.com/intent/tweet?text=WhatsMedi%20%E2%80%94%20Healthcare%20on%20WhatsApp&url=https%3A%2F%2Fwhatsmedi.com%2F", mark: "x" },
] as const;

function SocialMark({ mark }: { mark: (typeof SOCIAL_LINKS)[number]["mark"] }) {
  const common = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", "aria-hidden": true } as const;
  if (mark === "instagram") {
    return <svg {...common}><rect x="3" y="3" width="18" height="18" rx="5" stroke="currentColor" strokeWidth="1.8" /><circle cx="12" cy="12" r="4.2" stroke="currentColor" strokeWidth="1.8" /><circle cx="17.4" cy="6.7" r="1.1" fill="currentColor" /></svg>;
  }
  if (mark === "linkedin") {
    return <svg {...common}><path d="M6.1 8.3v9.6M6.1 5.9v.1M10.5 17.9v-5.2a3.1 3.1 0 0 1 6.2 0v5.2M10.5 12.7v5.2" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" /></svg>;
  }
  if (mark === "youtube") {
    return <svg {...common}><path d="M21 8.2a2.5 2.5 0 0 0-1.8-1.8C17.6 6 12 6 12 6s-5.6 0-7.2.4A2.5 2.5 0 0 0 3 8.2 26 26 0 0 0 2.7 12c0 1.3.1 2.6.3 3.8a2.5 2.5 0 0 0 1.8 1.8C6.4 18 12 18 12 18s5.6 0 7.2-.4a2.5 2.5 0 0 0 1.8-1.8c.2-1.2.3-2.5.3-3.8s-.1-2.6-.3-3.8Z" stroke="currentColor" strokeWidth="1.6" /><path d="m10 9.5 5 2.5-5 2.5v-5Z" fill="currentColor" /></svg>;
  }
  if (mark === "facebook") {
    return <svg {...common}><path d="M13.5 21v-8h2.7l.4-3h-3.1V8.1c0-.9.3-1.5 1.6-1.5h1.7V3.9c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.2V10H7.3v3h2.8v8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>;
  }
  if (mark === "whatsapp") {
    return <svg {...common}><path d="M20.5 11.7a8.4 8.4 0 0 1-12.4 7.4L3.5 20.5l1.4-4.4A8.4 8.4 0 1 1 20.5 11.7Z" stroke="currentColor" strokeWidth="1.7" /><path d="M8.4 8.6c.2-.3.4-.3.7-.3h.5c.2 0 .4.1.5.4l.7 1.7c.1.2.1.4-.1.6l-.5.6c.5 1 1.3 1.8 2.3 2.3l.6-.5c.2-.2.4-.2.6-.1l1.7.7c.3.1.4.3.4.5v.5c0 .3-.1.5-.3.7-.3.3-.8.5-1.3.5-2.3-.1-5.8-3.5-5.9-5.8 0-.6.2-1.1.5-1.3Z" fill="currentColor" /></svg>;
  }
  return <svg {...common}><path d="m5 4 14 16M19 4 5 20" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" /></svg>;
}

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
  const providerLinks = PROVIDER_JOURNEYS.map(([, label, href]) => ({ label, href }));

  const groups: Array<[string, FooterLink[]]> = [
    ["Products", CORE_PRODUCT_DETAILS.map(([slug, label]) => ({ label, href: `/products/${slug}` }))],
    ["For Seekers", SEEKER_JOURNEYS.map(([slug, label]) => ({ label, href: `/seekers/${slug}` }))],
    ["For Providers", providerLinks],
    ["Healthcare Solutions", [
      { label: "All Healthcare Solutions", href: "/solutions" },
      ...HEALTHCARE_SOLUTIONS.map((solution) => ({ label: solution.title, href: solution.href })),
    ]],
    ["AI Platform & Developers", AI_PLATFORM_DEVELOPER_SECTIONS.flatMap((section) => [
      { label: section.label, href: familyRoutes["ai-platform"], sectionHeading: true },
      ...section.links,
    ])],
    ["MediMitra™", MEDIMITRA_FOOTER_LINKS.map((link) => ({ label: link.label, href: link.href }))],
    ...(["resources", "trust", "company"] as WebsiteFamily[]).map(
      (family): [string, FooterLink[]] => [
        families[family].title,
        [
          { label: families[family].title, href: familyRoutes[family] },
          ...byFamily(family)
            .filter((item) => item.id !== "page" && item.id !== "company")
            .map((item) => ({ label: item.title, href: `/explore/${item.id}` })),
          ...(family === "company"
            ? [{ label: "GloJal Foundation", href: "https://www.glojal.org/", external: true }]
            : []),
        ],
      ],
    ),
  ];

  const renderGroup = ([title, links]: [string, FooterLink[]]) => (
    <section
      key={title}
      aria-labelledby={`footer-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
      className="min-w-0"
    >
      <h2
        id={`footer-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
        className="text-sm font-semibold text-slate-950"
      >
        {title}
      </h2>
      <div className="mt-3 grid gap-2">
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
  );

  return (
    <footer data-footer-frame="unified" aria-label="WhatsMedi site footer" className="border-t border-slate-200 bg-slate-50">
      <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8 lg:py-16">
        <div className="grid gap-x-8 gap-y-8 xl:grid-cols-5">
          <div data-footer-row="primary" className="grid min-w-0 grid-cols-1 gap-x-8 gap-y-8 sm:grid-cols-2 md:grid-cols-3 xl:col-span-5 xl:grid-cols-5">
            {groups.slice(0, 5).map(renderGroup)}
          </div>
          <div data-footer-row="secondary" className="grid min-w-0 grid-cols-1 gap-x-8 gap-y-8 sm:grid-cols-2 md:grid-cols-3 xl:col-span-5 xl:grid-cols-4">
            {groups.slice(5).map(renderGroup)}
          </div>
        </div>
        <div className="mt-10 flex flex-col gap-3 border-t border-slate-200 pt-6 text-sm text-slate-600 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-3">
            <p>
              <strong className="text-slate-950">WhatsMedi™</strong> — The Interface of Healthcare.
            </p>
            <nav aria-label="WhatsMedi social media" className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-xs font-medium text-slate-500">Follow WhatsMedi</span>
              {SOCIAL_LINKS.map((social) => (
                <a
                  key={social.label}
                  href={social.href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`${social.label} (opens in a new tab)`}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-600 transition-colors hover:border-teal-300 hover:text-teal-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
                >
                  <SocialMark mark={social.mark} />
                </a>
              ))}
            </nav>
          </div>
          <p className="max-w-sm">Pre-launch local review experience. Services and live clinical AI are not active.</p>
        </div>
      </div>
    </footer>
  );
}
