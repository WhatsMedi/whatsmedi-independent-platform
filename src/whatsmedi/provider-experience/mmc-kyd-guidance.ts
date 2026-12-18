import type { ProviderType } from './provider-type-registry';

export const MMC_KYD_GUIDANCE = {
  reviewedOn: '2026-12-18',
  councilSearch: 'https://www.maharashtramedicalcouncil.org.in/doctors',
  identityServices: 'https://www.maharashtramedicalcouncil.org.in/information/identity-services',
  kydPortal: 'https://kyd.co.in/mmc/',
  notices: 'https://www.maharashtramedicalcouncil.org.in/',
} as const;

/** Informational only. Never grants credential, listing or regulatory approval. */
export function getMmcKydGuidance(providerType: ProviderType | null | undefined) {
  if (providerType !== 'DOCTOR' && providerType !== 'CLINIC' && providerType !== 'HOSPITAL') return null;
  return {
    ...MMC_KYD_GUIDANCE,
    audience: providerType === 'DOCTOR' ? 'practitioner' : 'facility',
    regulatoryStatus: 'not_assessed' as const,
  };
}
