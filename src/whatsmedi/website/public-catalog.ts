import type { SitemapCategoryId } from "@/whatsmedi/seo/sitemap-registry";

export type WebsiteFamily = "products" | "seekers" | "providers" | "solutions" | "ai-platform" | "resources" | "trust" | "company";
export type CatalogEntry = Readonly<{ id: SitemapCategoryId; family: WebsiteFamily; title: string; audience: string; summary: string; journey: readonly string[]; source: "approved-positioning" | "reviewable-local-draft" }>;
export type SolutionAvailability = "Available" | "Limited Beta" | "Early Access" | "Planned";
export type HealthcareSolution = Readonly<{
  id: string;
  title: string;
  href: string;
  summary: string;
  capabilities: readonly string[];
  availability: SolutionAvailability;
}>;

export type NavigationLink = Readonly<{ label: string; href: string }>;
export type NavigationSection = Readonly<{ label: string; links: readonly NavigationLink[] }>;

/** Canonical brand hierarchy used by public copy and navigation. */
export const BRAND_HIERARCHY = {
  parent: { name: "WhatsMedi™", description: "The parent healthcare platform." },
  intelligence: { name: "MedCareGPT™", description: "Flagship conversational healthcare AI and shared intelligence." },
  products: [
    { name: "WhatsMedi Health™", audience: "Seeker experiences." },
    { name: "WhatsMedi Clinical Copilot™", audience: "Clinician workflows." },
    { name: "WhatsMedi One™", audience: "Provider workspace and operations." },
    { name: "WhatsMedi Healthcare AI Platform™", audience: "Developer and enterprise integration." },
  ],
} as const;

/** Canonical AI Platform & Developers structure shared by header and footer. */
export const AI_PLATFORM_DEVELOPER_SECTIONS: readonly NavigationSection[] = [
  { label: "CORE PLATFORM", links: [
    { label: "WhatsMedi Healthcare AI Platform™", href: "/products/healthcare-ai-platform" },
    { label: "Powered by MedCareGPT™", href: "/products/medcaregpt" },
  ] },
  { label: "AI CAPABILITIES", links: [
    { label: "Healthcare AI", href: "/explore/healthcare-ai" },
    { label: "Healthcare AI Agents", href: "/explore/ai-agents" },
  ] },
  { label: "BUILD & INTEGRATE", links: [
    { label: "Developers & APIs", href: "/explore/developers" },
    { label: "Integrations & Interoperability", href: "/explore/integrations" },
  ] },
] as const;

/** Footer-only MediMitra entry points. Restricted capabilities remain clearly labelled. */
export const MEDIMITRA_FOOTER_LINKS: readonly NavigationLink[] = [
  { label: "Explore MediMitra™", href: "/medimitra" },
  { label: "Become a WAHealthPreneur™ · Early Access", href: "/medimitra" },
  { label: "My MediMitra Network · Planned", href: "/medimitra" },
  { label: "My Provider Network · Planned", href: "/medimitra" },
  { label: "Earnings & Growth · Planned", href: "/medimitra" },
  { label: "Partner Login / My WhatsMedi Space · Early Access", href: "/login" },
] as const;

export const PUBLIC_FOOTER_SECTION_ORDER = [
  "Products",
  "For Seekers",
  "For Providers",
  "Healthcare Solutions",
  "AI Platform & Developers",
  "MediMitra™",
  "Resources & Learning",
  "Trust, Safety & Privacy",
  "Company",
] as const;

/** Canonical six-family solution taxonomy shared by the hub and navigation. */
export const HEALTHCARE_SOLUTIONS: readonly HealthcareSolution[] = [
  { id: "personal-family-health", title: "Personal & Family Health", href: "/seekers", summary: "Health understanding, family coordination and continuity pathways.", capabilities: ["Health questions and understanding", "Family-health coordination", "Follow-up pathways"], availability: "Early Access" },
  { id: "provider-solutions", title: "Healthcare Provider Solutions", href: "/providers", summary: "Accountable tools for clinicians, organisations and care teams.", capabilities: ["Provider category entry points", "Provider workspace direction", "Governed care coordination"], availability: "Early Access" },
  { id: "service-networks", title: "Healthcare Service Networks", href: "/explore/care-navigation", summary: "Discover and connect approved healthcare services responsibly.", capabilities: ["Care navigation", "Provider-network discovery", "Service continuity"], availability: "Planned" },
  { id: "enterprise-population-health", title: "Enterprise & Population Health", href: "/explore/enterprise", summary: "A future direction for organisation-level health programmes.", capabilities: ["Population-health programmes", "Organisation coordination", "Reviewable outcome pathways"], availability: "Planned" },
  { id: "insurance-payer", title: "Insurance & Payer Solutions", href: "/explore/payers", summary: "A future payer and benefits coordination direction.", capabilities: ["Payer journey coordination", "Benefits navigation", "Human-reviewed eligibility pathways"], availability: "Planned" },
  { id: "healthcare-ai-integrations", title: "Healthcare AI & Integrations", href: "/ai-platform", summary: "Governed AI and integration foundations for healthcare teams.", capabilities: ["MedCareGPT shared intelligence", "Governed AI routing", "Authorised integration patterns"], availability: "Limited Beta" },
] as const;

const entry = (id: SitemapCategoryId, family: WebsiteFamily, title: string, audience: string, summary: string, source: CatalogEntry["source"] = "reviewable-local-draft"): CatalogEntry => ({ id, family, title, audience, summary, source, journey: ["Understand the intended experience and its current availability.", "Register interest through the existing Early Access path when appropriate.", "Use an approved service only after identity, consent and release controls are available."] });

export const PUBLIC_CATALOG: readonly CatalogEntry[] = [
 entry("page","company","WhatsMedi homepage","Seekers, providers and the ecosystem","The public starting point for the WhatsMedi pre-launch experience.","approved-positioning"),
 entry("product","products","WhatsMedi products","Every healthcare relationship","Four connected product directions on one shared platform.","approved-positioning"),
 entry("medcaregpt","ai-platform","Powered by MedCareGPT™","Shared intelligence engine","The shared healthcare intelligence layer behind the four WhatsMedi products; the public site does not offer live clinical AI.","approved-positioning"),
 entry("seekers","seekers","For seekers and families","People exploring health information","A future health-understanding and care-navigation direction.","approved-positioning"),
 entry("providers","providers","For healthcare providers","Healthcare organizations and clinicians","A future accountable provider-workspace direction.","approved-positioning"),
 entry("provider-categories","providers","Provider categories","Healthcare service organizations","A local review index for future category journeys; no category service is operational."),
 entry("healthcare-ai","ai-platform","Healthcare AI","Healthcare ecosystem","A governed healthcare AI platform direction with safety and authorization boundaries.","approved-positioning"),
 entry("ai-agents","ai-platform","AI agents","Teams and developers","A local draft describing future governed agent patterns; no agent is publicly available."),
 entry("solutions","solutions","Healthcare solutions","Healthcare ecosystems","A connected healthcare journey from question to an authorized next step.","approved-positioning"),
 entry("health-conditions","seekers","Health information journeys","Seekers and families","A reviewable local draft for future health-information navigation; not clinical advice."),
 entry("preventive-health","seekers","Preventive health","Seekers and families","A reviewable local draft for future preventive-health learning journeys."),
 entry("family-health","seekers","Family health","Families and caregivers","A reviewable local draft for future authorized family-health coordination."),
 entry("diagnostics","providers","Diagnostics","Diagnostic providers","A reviewable local draft for future diagnostic-provider workflows."),
 entry("pharmacy-network","providers","Pharmacy network","Pharmacy providers","A reviewable local draft for future pharmacy-network connections."),
 entry("homecare","providers","Home care","Home-care providers","A reviewable local draft for future home-care coordination."),
 entry("care-navigation","seekers","Care navigation","Seekers and families","A reviewable local draft for future care-discovery and navigation."),
 entry("wholehealth","seekers","Whole health","Seekers and families","A reviewable local draft for future continuity and wellbeing experiences."),
 entry("enterprise","solutions","Enterprise solutions","Healthcare organizations","A reviewable local draft for future organization-level workflows."),
 entry("payers","solutions","Payer solutions","Payer organizations","A reviewable local draft; no payer workflow or transaction is active."),
 entry("developers","ai-platform","Developers","Developers and integration partners","A local draft for future governed developer access; documentation is not publicly released."),
 entry("integrations","ai-platform","Integrations","Integration partners","A local draft for future authorized integration patterns; no integration is active."),
 entry("partners","company","Partners","Healthcare ecosystem partners","A local draft for future partnerships; no partnership is represented as active."),
 entry("healthcare-guides","resources","Healthcare guides","Seekers and families","A local draft resource family; it contains no clinical education content."),
 entry("provider-guides","resources","Provider guides","Healthcare providers","A local draft resource family; it contains no operational guidance."),
 entry("research","resources","Research","Healthcare ecosystem","A local draft research area; no study or evidence claim is published."),
 entry("stories","resources","Stories","WhatsMedi community","A local draft stories area; no customer or partner story is published."),
 entry("news","resources","News","WhatsMedi community","A local draft newsroom area; no announcements are published."),
 entry("release","resources","Release notes","Product users","A local draft release area; it does not represent a production release."),
 entry("faq","resources","Frequently asked questions","Website visitors","A local draft navigation area pending approved public answers."),
 entry("safety","trust","Safety","All audiences","WhatsMedi is pre-launch and does not provide clinical diagnosis, treatment or autonomous decisions.","approved-positioning"),
 entry("privacy","trust","Privacy","All audiences","A local draft privacy information area pending approved legal text."),
 entry("security","trust","Security","All audiences","A local draft security information area pending approved security text."),
 entry("company","company","Company","All audiences","WhatsMedi™ — The Interface of Healthcare.","approved-positioning"),
] as const;

export const families: Readonly<Record<WebsiteFamily, { title: string; description: string }>> = {
 products:{title:"Products",description:"Four connected product directions on one platform."}, seekers:{title:"For Seekers",description:"Future health-understanding and care-navigation journeys."}, providers:{title:"For Providers",description:"Future accountable provider workspace directions."}, solutions:{title:"Healthcare Solutions",description:"Connected healthcare ecosystem journeys."}, "ai-platform":{title:"AI Platform & Developers",description:"Governed AI and integration directions."}, resources:{title:"Resources & Learning",description:"Reviewable local resource areas pending publication approval."}, trust:{title:"Trust, Safety & Privacy",description:"Clear safety boundaries and pending legal content."}, company:{title:"Company",description:"WhatsMedi’s positioning and ecosystem direction."},
};
export const byFamily=(family:WebsiteFamily)=>PUBLIC_CATALOG.filter(item=>item.family===family);
export const byId=(id:string)=>PUBLIC_CATALOG.find(item=>item.id===id);

export const SEEKER_JOURNEYS = [
 ["ask-health-question","Ask a Health Question","A safe, information-first starting point; no diagnosis or treatment is provided."],
 ["understand-symptom","Understand a Symptom","A future guided-understanding journey, subject to safety and clinical review."],
 ["understand-medical-report","Understand a Medical Report","A future report-understanding direction; no report upload or interpretation is active."],
 ["health-check","Take a Health Check","A future health-check journey; no assessment or medical result is active."],
 ["healthier-habits","Build Healthier Habits","A future continuity and habit-support direction."],
 ["family-health","Manage Family Health","A future consent-based family coordination direction."],
 ["find-care","Find and Navigate Care","A future care-discovery direction; no booking or provider network is active."],
 ["follow-up","Follow Up and Stay Connected","A future follow-up direction; no messaging service is active."],
] as const;
/** Founder-frozen public provider order. This is the single source for all public navigation. */
export const PROVIDER_JOURNEYS = [
 ["hospitals","Hospitals","/providers/hospitals"],
 ["doctors","Doctors","/providers/doctors"],
 ["clinics","Clinics","/providers/clinics"],
 ["optical","Optical","/providers/optical"],
 ["dental","Dental","/providers/dental"],
 ["diagnostics","Diagnostics","/providers/diagnostics"],
 ["phlebotomists","PhlebGo™ — Phlebotomists & PhleboPreneurs™","/providers/phlebotomists"],
 ["pharmacies","Pharmacies","/providers/pharmacies"],
 ["homecare","Homecare","/providers/homecare"],
 ["ambulance-services","Ambulance Services","/providers/ambulance-services"],
 ["rehabilitation","Rehabilitation","/providers/rehabilitation"],
 ["wellness","Wellness","/providers/wellness"],
 ["allied-healthcare","Allied Healthcare","/providers/allied-healthcare"],
 ["specialty-care","Specialty Care","/providers/specialty-care"],
] as const;
/** Public provider taxonomy count is intentionally frozen at fourteen. */
export const PUBLIC_PROVIDER_CATEGORY_COUNT = 14;
/** The four commercial/product surfaces shown as WhatsMedi's core products. */
export const CORE_PRODUCT_DETAILS = [
 ["whatsmedi-health","WhatsMedi Health™","A seeker/family-facing health-understanding direction."],
 ["clinical-copilot","WhatsMedi Clinical Copilot™","A professional AI-assistance direction for verified clinicians."],
 ["whatsmedi-one","WhatsMedi One™","A provider workspace direction for accountable engagement and coordination."],
 ["healthcare-ai-platform","WhatsMedi Healthcare AI Platform™","A governed connectivity and infrastructure direction."],
] as const;

/** MedCareGPT is the shared intelligence engine, with its existing route retained. */
export const SHARED_INTELLIGENCE = [
 ["medcaregpt","MedCareGPT™","Shared healthcare intelligence direction with governed synthetic preview only."],
] as const;

/** All five existing product routes remain statically generated. */
export const PRODUCT_DETAILS = [...CORE_PRODUCT_DETAILS, ...SHARED_INTELLIGENCE] as const;
