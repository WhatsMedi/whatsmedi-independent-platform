/**
 * Shared, non-clinical configuration for the universal provider entry path.
 * This is deliberately data-only: restricted capabilities remain disabled
 * until the existing server-side approval gates grant them.
 */
export const PROVIDER_TYPE_REGISTRY = {
  DOCTOR: { label: 'Doctor', presence: 'Digital Practice', operatingUnit: 'Practice', credentials: ['professional_registration'], capabilities: ['crm', 'care_coordination'] },
  CLINIC: { label: 'Clinic', presence: 'Digital Clinic', operatingUnit: 'Clinic', credentials: ['organisation_registration'], capabilities: ['crm', 'care_coordination'] },
  HOSPITAL: { label: 'Hospital', presence: 'Digital Hospital', operatingUnit: 'Hospital', credentials: ['organisation_registration', 'location_licence'], capabilities: ['crm'] },
  PHARMACY: { label: 'Pharmacy', presence: 'Digital Pharmacy', operatingUnit: 'Pharmacy', credentials: ['drug_licence', 'pharmacist_registration'], capabilities: ['crm'] },
  DIAGNOSTIC_LAB: { label: 'Diagnostic laboratory', presence: 'Digital Lab', operatingUnit: 'Laboratory', credentials: ['laboratory_registration'], capabilities: ['crm'] },
  IMAGING_CENTRE: { label: 'Imaging centre', presence: 'Digital Imaging Centre', operatingUnit: 'Imaging centre', credentials: ['facility_registration'], capabilities: ['crm'] },
  OPTICAL_PRACTICE: { label: 'Optical practice', presence: 'Digital Optical Practice', operatingUnit: 'Optical practice', credentials: ['organisation_registration'], capabilities: ['crm', 'care_coordination'] },
  OPTOMETRIST: { label: 'Optometrist', presence: 'Digital Optometry Practice', operatingUnit: 'Practice', credentials: ['professional_registration'], capabilities: ['crm', 'care_coordination'] },
  DENTIST: { label: 'Dentist', presence: 'Digital Dental Clinic', operatingUnit: 'Dental clinic', credentials: ['professional_registration'], capabilities: ['crm', 'care_coordination'] },
  PHYSIOTHERAPIST: { label: 'Physiotherapist', presence: 'Digital Physiotherapy Practice', operatingUnit: 'Practice', credentials: ['professional_registration'], capabilities: ['crm', 'care_coordination'] },
  HOMECARE_AGENCY: { label: 'Homecare agency', presence: 'Digital Homecare Centre', operatingUnit: 'Homecare centre', credentials: ['organisation_registration'], capabilities: ['crm'] },
  NURSING_PROVIDER: { label: 'Nursing provider', presence: 'Digital Nursing Service', operatingUnit: 'Nursing service', credentials: ['professional_registration'], capabilities: ['crm', 'care_coordination'] },
  MENTAL_HEALTH_PROFESSIONAL: { label: 'Mental-health professional', presence: 'Digital Mental Health Practice', operatingUnit: 'Practice', credentials: ['professional_registration'], capabilities: ['crm', 'care_coordination'] },
  SPECIALTY_CARE: { label: 'Specialty care', presence: 'Digital Specialty Practice', operatingUnit: 'Practice', credentials: ['professional_registration'], capabilities: ['crm', 'care_coordination'] },
  AMBULANCE_SERVICE: { label: 'Ambulance service', presence: 'Digital Ambulance Service', operatingUnit: 'Ambulance service', credentials: ['transport_licence'], capabilities: ['crm'] },
  HOMECARE: { label: 'Homecare', presence: 'Digital Homecare', operatingUnit: 'Homecare service', credentials: ['organisation_registration'], capabilities: ['crm'] },
  WELLNESS: { label: 'Wellness', presence: 'Digital Wellness Practice', operatingUnit: 'Wellness practice', credentials: ['organisation_registration'], capabilities: ['crm', 'care_coordination'] },
} as const;

export type ProviderType = keyof typeof PROVIDER_TYPE_REGISTRY;
export const PROVIDER_TYPES = Object.keys(PROVIDER_TYPE_REGISTRY) as ProviderType[];
export const isProviderType = (value: unknown): value is ProviderType =>
  typeof value === 'string' && Object.prototype.hasOwnProperty.call(PROVIDER_TYPE_REGISTRY, value);

/**
 * Public provider discovery has fourteen frozen categories. This mapping keeps
 * that public taxonomy separate from the governed activation codes: a category
 * without an approved activation contract remains Early Access and can never
 * be turned into provider authority by a client-selected value.
 */
export const PROVIDER_ONBOARDING_CATEGORIES = [
  { slug: 'hospitals', label: 'Hospitals', providerType: 'HOSPITAL' },
  { slug: 'doctors', label: 'Doctors', providerType: 'DOCTOR' },
  { slug: 'clinics', label: 'Clinics', providerType: 'CLINIC' },
  { slug: 'optical', label: 'Optical', providerType: 'OPTICAL_PRACTICE' },
  { slug: 'dental', label: 'Dental', providerType: 'DENTIST' },
  { slug: 'diagnostics', label: 'Diagnostics', providerType: 'DIAGNOSTIC_LAB' },
  { slug: 'phlebotomists', label: 'PhlebGo™ — Phlebotomists & PhleboPreneurs™', providerType: null },
  { slug: 'pharmacies', label: 'Pharmacies', providerType: 'PHARMACY' },
  { slug: 'homecare', label: 'Homecare', providerType: 'HOMECARE' },
  { slug: 'ambulance-services', label: 'Ambulance Services', providerType: 'AMBULANCE_SERVICE' },
  { slug: 'rehabilitation', label: 'Rehabilitation', providerType: 'PHYSIOTHERAPIST' },
  { slug: 'wellness', label: 'Wellness', providerType: 'WELLNESS' },
  { slug: 'allied-healthcare', label: 'Allied Healthcare', providerType: 'NURSING_PROVIDER' },
  { slug: 'specialty-care', label: 'Specialty Care', providerType: 'SPECIALTY_CARE' },
] as const satisfies ReadonlyArray<{ slug: string; label: string; providerType: ProviderType | null }>;

export type ProviderOnboardingCategory = typeof PROVIDER_ONBOARDING_CATEGORIES[number];
