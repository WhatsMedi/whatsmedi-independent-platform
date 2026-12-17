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
  DENTIST: { label: 'Dentist', presence: 'Digital Dental Clinic', operatingUnit: 'Dental clinic', credentials: ['professional_registration'], capabilities: ['crm', 'care_coordination'] },
  PHYSIOTHERAPIST: { label: 'Physiotherapist', presence: 'Digital Physiotherapy Practice', operatingUnit: 'Practice', credentials: ['professional_registration'], capabilities: ['crm', 'care_coordination'] },
  HOMECARE_AGENCY: { label: 'Homecare agency', presence: 'Digital Homecare Centre', operatingUnit: 'Homecare centre', credentials: ['organisation_registration'], capabilities: ['crm'] },
  NURSING_PROVIDER: { label: 'Nursing provider', presence: 'Digital Nursing Service', operatingUnit: 'Nursing service', credentials: ['professional_registration'], capabilities: ['crm', 'care_coordination'] },
  MENTAL_HEALTH_PROFESSIONAL: { label: 'Mental-health professional', presence: 'Digital Mental Health Practice', operatingUnit: 'Practice', credentials: ['professional_registration'], capabilities: ['crm', 'care_coordination'] },
  AMBULANCE_SERVICE: { label: 'Ambulance service', presence: 'Digital Ambulance Service', operatingUnit: 'Ambulance service', credentials: ['transport_licence'], capabilities: ['crm'] },
} as const;

export type ProviderType = keyof typeof PROVIDER_TYPE_REGISTRY;
export const PROVIDER_TYPES = Object.keys(PROVIDER_TYPE_REGISTRY) as ProviderType[];
export const isProviderType = (value: unknown): value is ProviderType =>
  typeof value === 'string' && value in PROVIDER_TYPE_REGISTRY;
