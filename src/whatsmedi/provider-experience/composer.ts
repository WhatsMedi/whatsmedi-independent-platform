import type { ProviderExperienceContext, ValueLedgerSummary } from './service';
export interface DashboardCard {
  id: string;
  label: string;
  value: number;
}
export interface DashboardLink {
  label: string;
  href: string;
}
export interface CapabilityAnnouncement {
  id: string;
  capability: string;
  providerBenefit: string;
  eligibleProviderTypes: readonly string[];
  requiredPermission: string;
  requiredEntitlement: 'digitalClinic';
  activationState: 'active' | 'available';
  availableFrom: string;
  href: string;
}
export interface DashboardDefinition {
  title: string;
  navigation: DashboardLink[];
  summaryCards: DashboardCard[];
  attentionItems: DashboardCard[];
  quickActions: DashboardLink[];
  workQueues: DashboardCard[];
  valueLedger: ValueLedgerSummary | null;
  whatsNew: CapabilityAnnouncement[];
  intelligenceBriefing: { status: 'not_available'; gate: 4 };
  unavailable: string[];
}
export const PROVIDER_COMPOSITIONS: Record<
  string,
  { title: string; unavailable: string[] }
> = {
  DOCTOR: {
    title: 'Your practice',
    unavailable: [
      'Consultations',
      'Prescriptions',
      'Test orders',
      'Referrals',
      'Clinical notes',
    ],
  },
  CLINIC: { title: 'Your clinic', unavailable: ['Billing', 'Staff reports'] },
  HOSPITAL: {
    title: 'Hospital operations',
    unavailable: ['Admissions', 'Discharges', 'Bed management', 'Billing'],
  },
  DIAGNOSTIC_LAB: {
    title: 'Diagnostic operations',
    unavailable: [
      'Sample collection',
      'Report workflow',
      'Turnaround tracking',
      'Critical results',
    ],
  },
  PHARMACY: {
    title: 'Pharmacy operations',
    unavailable: ['Prescription orders', 'Inventory', 'Fulfilment', 'Payments'],
  },
  HOMECARE: {
    title: 'Homecare coordination',
    unavailable: [
      'Visit scheduling',
      'Caregiver assignment',
      'Visit notes',
      'Patient monitoring',
    ],
  },
  WELLNESS: {
    title: 'Wellness practice',
    unavailable: ['Plans', 'Sessions', 'Adherence', 'Renewals'],
  },
};
const announcements: CapabilityAnnouncement[] = [
  {
    id: 'care-continuity',
    capability: 'Care coordination',
    providerBenefit: 'Keep patient requests, tasks and follow-ups together.',
    eligibleProviderTypes: Object.keys(PROVIDER_COMPOSITIONS),
    requiredPermission: 'clinical:read',
    requiredEntitlement: 'digitalClinic',
    activationState: 'active',
    availableFrom: '2026-09-26T00:00:00Z',
    href: '/provider/patients',
  },
];
export function composeDashboard(
  context: ProviderExperienceContext,
  ledger: ValueLedgerSummary | null,
  now = new Date()
): DashboardDefinition {
  const has = (p: string) => context.permissions.includes(p);
  const active = context.entitlements.digitalClinic;
  const composition = PROVIDER_COMPOSITIONS[context.providerType] ?? {
    title: 'Provider workspace',
    unavailable: [],
  };
  const cards: DashboardCard[] =
    has('operations:read') && active
      ? [
          {
            id: 'appointments',
            label: 'Appointments today',
            value: context.counts.appointmentsToday ?? 0,
          },
          {
            id: 'followups',
            label: 'Pending follow-ups',
            value: context.counts.pendingFollowUps ?? 0,
          },
          {
            id: 'tasks',
            label: 'Open tasks',
            value: context.counts.openTasks ?? 0,
          },
        ]
      : [];
  const navigation: DashboardLink[] = [{ label: 'Overview', href: '/provider' }];
  if (active && context.providerId && has('operations:read'))
    navigation.push({ label: 'Work', href: '/provider/appointments' });
  if (has('operations:read')) navigation.push({ label: 'HealthMap', href: '/provider/health-map' });
  if (has('value:read')) navigation.push({ label: 'Value', href: '/provider#value' });
  if (active && context.activatedCapabilities.crm && has('operations:read'))
    navigation.push({ label: 'Inbox', href: '/inbox' });
  if (active && context.activatedCapabilities.caredesk && has('clinical:read'))
    navigation.push({
      label: 'Patients',
      href: '/provider/patients',
    });
  if (active && context.activatedCapabilities.caredesk && has('clinical:read'))
    navigation.push({ label: 'Follow-ups', href: '/provider/follow-ups' });
  if (has('settings:write'))
    navigation.push(
      { label: 'Services', href: '/provider/services' },
      { label: 'Settings', href: '/settings' }
    );
  return {
    title: composition.title,
    navigation,
    summaryCards: cards,
    attentionItems: cards.filter((c) => c.id !== 'appointments' && c.value > 0),
    quickActions:
      active && context.activatedCapabilities.caredesk && has('clinical:write')
        ? [{ label: 'Register patient request', href: '/provider/patients' }]
        : [],
    workQueues: cards.filter((c) => c.id !== 'appointments'),
    valueLedger: has('value:read') ? ledger : null,
    whatsNew: announcements.filter(
      (a) =>
        active &&
        context.activatedCapabilities.caredesk &&
        has(a.requiredPermission) &&
        a.eligibleProviderTypes.includes(context.providerType) &&
        new Date(a.availableFrom) <= now
    ),
    intelligenceBriefing: { status: 'not_available', gate: 4 },
    unavailable: composition.unavailable,
  };
}
