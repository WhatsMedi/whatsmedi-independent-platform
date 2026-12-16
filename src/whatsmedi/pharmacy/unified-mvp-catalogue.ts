/**
 * Unified pharmacy MVP capability inventory. This is a planning and routing
 * contract, NOT an authorization engine or a production release flag.
 * Existing server-side actor, tenant, consent and release checks remain mandatory.
 * Every capability is disabled for runtime activation by this module.
 */
export const PHARMACY_MVP_ROLES = [
  'seeker', 'pharmacy_owner', 'pharmacist', 'pharmacy_staff',
  'fulfilment_partner', 'growth_partner', 'support', 'compliance',
  'finance', 'admin', 'super_admin', 'management', 'ai_agent',
] as const;
export type PharmacyMvpRole = typeof PHARMACY_MVP_ROLES[number];
export type ChannelDisposition = 'conversation_candidate' | 'flow_candidate' | 'secure_handoff_candidate' | 'blocked';
export type Phase = 'P0' | 'P1' | 'P2' | 'DEFERRED';
type Capability = Readonly<{
  roles: readonly PharmacyMvpRole[];
  phase: Phase;
  whatsapp: ChannelDisposition;
  sensitive: boolean;
}>;
export const PHARMACY_MVP_CAPABILITIES = {
  'workspace.select': { roles: ['seeker','pharmacy_owner','pharmacist','pharmacy_staff','fulfilment_partner','growth_partner','support','compliance','finance','admin','super_admin','management'], phase: 'P0', whatsapp: 'conversation_candidate', sensitive: true },
  'pharmacy.register': { roles: ['pharmacy_owner','growth_partner'], phase: 'P0', whatsapp: 'flow_candidate', sensitive: false },
  'licence.submit': { roles: ['pharmacy_owner'], phase: 'P0', whatsapp: 'secure_handoff_candidate', sensitive: true },
  'licence.verify': { roles: ['compliance'], phase: 'P0', whatsapp: 'secure_handoff_candidate', sensitive: true },
  'pharmacist.submit': { roles: ['pharmacist','pharmacy_owner'], phase: 'P0', whatsapp: 'secure_handoff_candidate', sensitive: true },
  'pharmacist.verify': { roles: ['compliance'], phase: 'P0', whatsapp: 'secure_handoff_candidate', sensitive: true },
  'website.preview': { roles: ['pharmacy_owner'], phase: 'P0', whatsapp: 'secure_handoff_candidate', sensitive: false },
  'website.publish': { roles: ['pharmacy_owner'], phase: 'P0', whatsapp: 'secure_handoff_candidate', sensitive: true },
  'qr.generate': { roles: ['pharmacy_owner'], phase: 'P1', whatsapp: 'conversation_candidate', sensitive: false },
  'stock.update': { roles: ['pharmacy_owner','pharmacy_staff'], phase: 'P1', whatsapp: 'secure_handoff_candidate', sensitive: true },
  'stock.import': { roles: ['pharmacy_owner','pharmacy_staff'], phase: 'P1', whatsapp: 'secure_handoff_candidate', sensitive: true },
  'staff.manage': { roles: ['pharmacy_owner'], phase: 'P1', whatsapp: 'secure_handoff_candidate', sensitive: true },
  'enquiry.general': { roles: ['seeker','pharmacy_owner','pharmacy_staff'], phase: 'P1', whatsapp: 'conversation_candidate', sensitive: false },
  'prescription.review': { roles: ['pharmacist'], phase: 'P2', whatsapp: 'secure_handoff_candidate', sensitive: true },
  'support.create': { roles: ['seeker','pharmacy_owner','pharmacist','pharmacy_staff','growth_partner','fulfilment_partner'], phase: 'P1', whatsapp: 'conversation_candidate', sensitive: false },
  'subscription.view': { roles: ['pharmacy_owner','finance'], phase: 'P2', whatsapp: 'secure_handoff_candidate', sensitive: true },
  'management.summary': { roles: ['management'], phase: 'P1', whatsapp: 'secure_handoff_candidate', sensitive: true },
  'service.assurance': { roles: ['ai_agent','support','management'], phase: 'P1', whatsapp: 'secure_handoff_candidate', sensitive: true },
  'medicine.order': { roles: ['seeker','pharmacist','pharmacy_owner'], phase: 'DEFERRED', whatsapp: 'blocked', sensitive: true },
  'medicine.payment': { roles: ['seeker','finance'], phase: 'DEFERRED', whatsapp: 'blocked', sensitive: true },
  'medicine.delivery': { roles: ['fulfilment_partner','pharmacist'], phase: 'DEFERRED', whatsapp: 'blocked', sensitive: true },
} as const satisfies Readonly<Record<string, Capability>>;
export type PharmacyMvpCapability = keyof typeof PHARMACY_MVP_CAPABILITIES;

/** Catalogue lookup only; never interpret a returned entry as permission. */
export function pharmacyMvpCapability(id: string): Capability | null {
  if (!Object.prototype.hasOwnProperty.call(PHARMACY_MVP_CAPABILITIES, id)) return null;
  return PHARMACY_MVP_CAPABILITIES[id as PharmacyMvpCapability];
}
