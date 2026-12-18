/** Presentation-only projection. Never grants publication or verification authority. */
export function digitalPresenceReadiness(input: {
  provider_type?: unknown;
  lifecycle_state?: unknown;
  verification_status?: unknown;
  public_listing_enabled?: unknown;
} | null | undefined) {
  if (!input || !['DOCTOR', 'CLINIC', 'HOSPITAL'].some(type => type === input.provider_type)) return null;
  if (input.lifecycle_state === 'paused' || input.verification_status === 'suspended') return 'restricted' as const;
  if (!['pending_review', 'pending_credentials'].some(state => state === input.lifecycle_state) || input.verification_status !== 'verified') return 'verification_required' as const;
  if (input.public_listing_enabled !== true) return 'publication_required' as const;
  // Listing permission does not establish a published, verified public destination.
  return 'destination_required' as const;
}
