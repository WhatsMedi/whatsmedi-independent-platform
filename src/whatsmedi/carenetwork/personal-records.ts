import { requireAuthenticatedSeeker } from '@/lib/auth/seeker';
import { supabaseAdmin } from '@/lib/flows/admin-client';

export type PersonalRecordsView = 'health' | 'care';
export type PersonalRecord = {
  id: string;
  title: string;
  status: string;
  verification?: string;
  source: string;
  recordedAt: string | null;
};
export type PersonalRecordGroup = {
  id: string;
  label: string;
  items: PersonalRecord[];
  limited: boolean;
};
export type PersonalRecords = {
  questionProvider?: string;
  view: PersonalRecordsView;
  generatedAt: string;
  groups: PersonalRecordGroup[];
};
type Definition = {
  id: string;
  label: string;
  table: string;
  title?: string;
  date: string;
  status: string;
  clinical?: boolean;
};
const definitions: Record<PersonalRecordsView, Definition[]> = {
  health: [
    {
      id: 'reports',
      label: 'Diagnostic reports',
      table: 'whatsmedi_care_reports',
      date: 'created_at',
      status: 'status',
    },
    {
      id: 'observations',
      label: 'Recorded observations',
      table: 'whatsmedi_health_observations',
      title: 'display_text',
      date: 'measured_at',
      status: 'verification_status',
      clinical: true,
    },
    {
      id: 'conditions',
      label: 'Conditions',
      table: 'whatsmedi_health_conditions',
      title: 'display_text',
      date: 'recorded_at',
      status: 'status',
      clinical: true,
    },
    {
      id: 'medications',
      label: 'Medicines recorded',
      table: 'whatsmedi_health_medications',
      title: 'medication_name',
      date: 'recorded_at',
      status: 'status',
      clinical: true,
    },
    {
      id: 'allergies',
      label: 'Allergies recorded',
      table: 'whatsmedi_health_allergies',
      title: 'allergen',
      date: 'recorded_at',
      status: 'status',
      clinical: true,
    },
    {
      id: 'documents',
      label: 'Document records',
      table: 'whatsmedi_health_documents',
      title: 'title',
      date: 'recorded_at',
      status: 'extraction_status',
      clinical: true,
    },
  ],
  care: [
    {
      id: 'requests',
      label: 'Provider requests',
      table: 'whatsmedi_provider_requests',
      date: 'updated_at',
      status: 'state',
    },
    {
      id: 'journeys',
      label: 'Care journeys',
      table: 'whatsmedi_journeys',
      title: 'definition_code',
      date: 'updated_at',
      status: 'state',
    },
    {
      id: 'appointments',
      label: 'Appointments',
      table: 'whatsmedi_appointments',
      title: 'appointment_type',
      date: 'scheduled_at',
      status: 'status',
    },
    {
      id: 'follow-ups',
      label: 'Follow-ups',
      table: 'whatsmedi_follow_ups',
      title: 'follow_up_type',
      date: 'scheduled_at',
      status: 'status',
    },
    {
      id: 'outcomes',
      label: 'Recorded outcomes',
      table: 'whatsmedi_outcomes',
      title: 'outcome_type',
      date: 'occurred_at',
      status: 'status',
    },
  ],
};
const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value : null);

/** Read-only projection. Neither caller-supplied IDs nor storage URLs cross this boundary. */
export async function readPersonalRecords(view: PersonalRecordsView): Promise<PersonalRecords> {
  const seeker = await requireAuthenticatedSeeker();
  const db = supabaseAdmin();
  const groups = await Promise.all(
    definitions[view].map(async (definition) => {
      const columns = [
        'id',
        ...(definition.title ? [definition.title] : []),
        definition.status,
        definition.date,
        ...(definition.clinical
          ? [
              'source',
              ...(definition.status === 'verification_status' ? [] : ['verification_status']),
            ]
          : []),
        ...(definition.id === 'observations' ? ['value_numeric', 'unit'] : []),
      ].join(',');
      const result = await db
        .from(definition.table)
        .select(columns)
        .eq('account_id', seeker.accountId)
        .eq('person_id', seeker.personId)
        .order(definition.date, { ascending: false, nullsFirst: false })
        .order('id', { ascending: false })
        .limit(101);
      if (result.error) throw new Error('Personal records unavailable');
      const rows = (result.data ?? []) as unknown as Record<string, unknown>[];
      const items = rows.slice(0, 100).map((row) => {
        if (!text(row.id)) throw new Error('Personal record missing identity');
        return {
          id: String(row.id),
          title:
            ((definition.title ? text(row[definition.title]) : null) ?? definition.label) +
            (definition.id === 'observations' &&
            row.verification_status === 'verified' &&
            row.value_numeric != null
              ? ' · ' + String(row.value_numeric) + ' ' + (text(row.unit) ?? '')
              : ''),
          status: text(row[definition.status]) ?? 'unknown',
          ...(definition.clinical
            ? { verification: text(row.verification_status) ?? 'unverified' }
            : {}),
          source: definition.clinical ? (text(row.source) ?? 'unknown') : definition.label,
          recordedAt: text(row[definition.date]),
        };
      });
      return { id: definition.id, label: definition.label, items, limited: rows.length > 100 };
    })
  );
  let questionProvider: string | undefined;
  if (process.env.WHATSMEDI_QUESTION_AI === 'enabled') {
    const { data } = await db
      .from('whatsmedi_ai_config')
      .select('provider')
      .eq('account_id', seeker.accountId)
      .eq('enabled', true)
      .maybeSingle();
    if (data && ['openai', 'anthropic', 'google'].includes(data.provider))
      questionProvider = data.provider;
  }
  return { view, questionProvider, generatedAt: new Date().toISOString(), groups };
}
