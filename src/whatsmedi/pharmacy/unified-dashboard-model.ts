import { PHARMACY_MVP_CAPABILITIES, PHARMACY_MVP_ROLES, type PharmacyMvpCapability } from './unified-mvp-catalogue';
import type { WorkspaceLoginResult } from './unified-workspace-login';
import type { WorkspaceSelection } from './unified-workspace-selection';

type Role = WorkspaceSelection['role'];
export const WORKSPACE_LABELS = {
  seeker: 'Personal Health', pharmacy_owner: 'Pharmacy Owner',
  pharmacist: 'Registered Pharmacist', pharmacy_staff: 'Pharmacy Staff',
  fulfilment_partner: 'Fulfilment Partner', growth_partner: 'Growth Partner',
  support: 'Support', compliance: 'Compliance', finance: 'Finance',
  admin: 'Administration', super_admin: 'System Governance', management: 'Founders & Management',
} as const satisfies Record<Role, string>;

const LABELS = {
  'workspace.select': 'Switch workspace', 'pharmacy.register': 'Register pharmacy',
  'licence.submit': 'Submit licence', 'licence.verify': 'Verify licence',
  'pharmacist.submit': 'Submit pharmacist details', 'pharmacist.verify': 'Verify pharmacist',
  'website.preview': 'Website preview', 'website.publish': 'Website publication',
  'qr.generate': 'Counter QR', 'stock.update': 'Stock update', 'stock.import': 'Import stock',
  'staff.manage': 'Manage staff', 'enquiry.general': 'General enquiries',
  'prescription.review': 'Prescription review', 'support.create': 'Support request',
  'subscription.view': 'Subscription details', 'management.summary': 'Business summary',
  'service.assurance': 'Service assurance', 'medicine.order': 'Medicine order',
  'medicine.payment': 'Medicine payment', 'medicine.delivery': 'Medicine delivery',
} as const satisfies Record<PharmacyMvpCapability, string>;

export type DashboardTile = Readonly<{
  id: PharmacyMvpCapability;
  label: string;
  availability: 'not_connected';
}>;
export type DashboardModel =
  | Readonly<{ state: 'unavailable' }>
  | Readonly<{ state: 'preview'; title: string; tiles: readonly DashboardTile[] }>;

/**
 * Presentation only. Never authorizes a request, exposes account identifiers
 * or claims that a capability is live. No user-supplied role is accepted as
 * access evidence; the caller must supply a fresh server login result in
 * future integration. Do not wire to production until release review.
 */
export function buildWorkspaceDashboard(login: WorkspaceLoginResult): DashboardModel {
  if (login.state !== 'selected') return { state: 'unavailable' };
  const role = login.workspace.role;
  if (!PHARMACY_MVP_ROLES.includes(role) || (role as string) === 'ai_agent' ||
      !Object.prototype.hasOwnProperty.call(WORKSPACE_LABELS, role))
    return { state: 'unavailable' };
  const keys = Object.keys(PHARMACY_MVP_CAPABILITIES) as PharmacyMvpCapability[];
  const tiles = keys.filter(id => {
    const capability = PHARMACY_MVP_CAPABILITIES[id];
    return id !== 'workspace.select' && capability.phase !== 'DEFERRED' &&
      (capability.roles as readonly string[]).includes(role);
  }).map(id => ({ id, label: LABELS[id], availability: 'not_connected' as const }));
  return { state: 'preview', title: WORKSPACE_LABELS[role], tiles };
}
