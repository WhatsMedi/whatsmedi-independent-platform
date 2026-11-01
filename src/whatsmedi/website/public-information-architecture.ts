import { SITEMAP_CATEGORY_IDS, type SitemapCategoryId } from "@/whatsmedi/seo/sitemap-registry";

export const PUBLIC_WEBSITE_SECTIONS = ["products", "seekers", "providers", "healthcare-solutions", "ai-platform-developers", "knowledge-resources", "trust-safety-privacy", "company"] as const;
export type PublicWebsiteSection = (typeof PUBLIC_WEBSITE_SECTIONS)[number];
export type PublicInformationCategory = Readonly<{ category: SitemapCategoryId; section: PublicWebsiteSection; contentState: "implemented-on-homepage" | "requires-approved-content" | "requires-approved-legal-source"; publicationState: "blocked"; reason: string }>;

const assignment: Record<SitemapCategoryId, Omit<PublicInformationCategory, "category">> = {
  page: { section: "company", contentState: "implemented-on-homepage", publicationState: "blocked", reason: "Homepage exists but global noindex and D1 publication gates remain closed." },
  product: { section: "products", contentState: "implemented-on-homepage", publicationState: "blocked", reason: "Four product summaries are present only on the homepage." },
  medcaregpt: { section: "products", contentState: "implemented-on-homepage", publicationState: "blocked", reason: "Homepage describes the synthetic-only intelligence layer." },
  seekers: { section: "seekers", contentState: "implemented-on-homepage", publicationState: "blocked", reason: "Homepage provides only high-level seeker information." },
  providers: { section: "providers", contentState: "implemented-on-homepage", publicationState: "blocked", reason: "Homepage provides only high-level provider information." },
  "provider-categories": { section: "providers", contentState: "requires-approved-content", publicationState: "blocked", reason: "No approved public vertical content source is available." },
  "healthcare-ai": { section: "ai-platform-developers", contentState: "implemented-on-homepage", publicationState: "blocked", reason: "Homepage describes planned governed healthcare AI." },
  "ai-agents": { section: "ai-platform-developers", contentState: "requires-approved-content", publicationState: "blocked", reason: "No approved public agent capability descriptions are available." },
  solutions: { section: "healthcare-solutions", contentState: "implemented-on-homepage", publicationState: "blocked", reason: "Six-family Solutions hub is implemented; global noindex and D1 publication gates remain closed." },
  "health-conditions": { section: "seekers", contentState: "requires-approved-content", publicationState: "blocked", reason: "Clinical content needs approved safety and editorial review." },
  "preventive-health": { section: "seekers", contentState: "requires-approved-content", publicationState: "blocked", reason: "No approved public content source is available." },
  "family-health": { section: "seekers", contentState: "requires-approved-content", publicationState: "blocked", reason: "No approved public content source is available." },
  diagnostics: { section: "providers", contentState: "requires-approved-content", publicationState: "blocked", reason: "No approved public provider vertical content source is available." },
  "pharmacy-network": { section: "providers", contentState: "requires-approved-content", publicationState: "blocked", reason: "No approved public provider vertical content source is available." },
  homecare: { section: "providers", contentState: "requires-approved-content", publicationState: "blocked", reason: "No approved public provider vertical content source is available." },
  "care-navigation": { section: "seekers", contentState: "requires-approved-content", publicationState: "blocked", reason: "No approved public content source is available." },
  wholehealth: { section: "seekers", contentState: "requires-approved-content", publicationState: "blocked", reason: "No approved public content source is available." },
  enterprise: { section: "healthcare-solutions", contentState: "requires-approved-content", publicationState: "blocked", reason: "No approved enterprise content source is available." },
  payers: { section: "healthcare-solutions", contentState: "requires-approved-content", publicationState: "blocked", reason: "No approved payer content source is available." },
  developers: { section: "ai-platform-developers", contentState: "requires-approved-content", publicationState: "blocked", reason: "Developer documentation is not approved for public publication." },
  integrations: { section: "ai-platform-developers", contentState: "requires-approved-content", publicationState: "blocked", reason: "Integration availability has not been approved for public publication." },
  partners: { section: "company", contentState: "requires-approved-content", publicationState: "blocked", reason: "No approved partnership content source is available." },
  "healthcare-guides": { section: "knowledge-resources", contentState: "requires-approved-content", publicationState: "blocked", reason: "No approved healthcare education content source is available." },
  "provider-guides": { section: "knowledge-resources", contentState: "requires-approved-content", publicationState: "blocked", reason: "No approved provider learning content source is available." },
  research: { section: "knowledge-resources", contentState: "requires-approved-content", publicationState: "blocked", reason: "No approved research publications are available." },
  stories: { section: "knowledge-resources", contentState: "requires-approved-content", publicationState: "blocked", reason: "No approved customer or partner stories are available." },
  news: { section: "knowledge-resources", contentState: "requires-approved-content", publicationState: "blocked", reason: "No approved newsroom content is available." },
  release: { section: "knowledge-resources", contentState: "requires-approved-content", publicationState: "blocked", reason: "No approved public release notes are available." },
  faq: { section: "knowledge-resources", contentState: "requires-approved-content", publicationState: "blocked", reason: "No approved public FAQ source is available." },
  safety: { section: "trust-safety-privacy", contentState: "implemented-on-homepage", publicationState: "blocked", reason: "Homepage contains high-level safety limitations only." },
  privacy: { section: "trust-safety-privacy", contentState: "requires-approved-legal-source", publicationState: "blocked", reason: "No approved legal privacy text is available." },
  security: { section: "trust-safety-privacy", contentState: "requires-approved-legal-source", publicationState: "blocked", reason: "No approved public security text is available." },
  company: { section: "company", contentState: "implemented-on-homepage", publicationState: "blocked", reason: "Homepage contains the currently approved brand positioning only." },
};

export const PUBLIC_INFORMATION_ARCHITECTURE: readonly PublicInformationCategory[] = SITEMAP_CATEGORY_IDS.map((category) => ({ category, ...assignment[category] }));
