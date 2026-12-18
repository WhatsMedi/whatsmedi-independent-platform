import { approvedPublicFields } from './public-presence-policy';
import { validateProfileDetails, PROFILE_DETAIL_FIELDS } from './profile-detail-contract';

/** Private draft presentation only. Never a publication decision or public lookup. */
export function buildSeekerProfilePreview(fields: unknown, details: unknown) {
  const identity = approvedPublicFields(fields);
  const content = validateProfileDetails(details);
  if (!identity || !content) return null;
  const categoryLabels = { DOCTOR: 'Doctor', CLINIC: 'Clinic', HOSPITAL: 'Hospital' };
  return {
    displayName: identity.displayName,
    category: categoryLabels[identity.providerType],
    sections: PROFILE_DETAIL_FIELDS.flatMap(([key,label]) => content[key] ? [{key,label,value:content[key]!}] : []),
    publicationEnabled: false as const,
    actions: ['Appointment requests','Patient Connect QR','WhatsApp Patient Desk','Digital visiting card'].map(label=>({label,enabled:false as const})),
  };
}
