import type { SupabaseClient } from '@supabase/supabase-js';
import { createWhatsMediGate1ProductionRuntime } from './gate-1-production-runtime';
import type {
  AppointmentAdapter,
  AppointmentBookingRequest,
  AppointmentRecord,
} from './healthcare-action-handlers';

/** Real CRM request adapter; never claims external provider confirmation. */
export class Gate4AppointmentAdapter implements AppointmentAdapter {
  constructor(private readonly db: SupabaseClient) {}
  async create(request: AppointmentBookingRequest): Promise<AppointmentRecord> {
    if (!request.executionId)
      throw new Error('Durable ActionExecutor claim required');
    const { data, error } = await this.db.rpc(
      'create_whatsmedi_gate4_appointment',
      { p_execution_id: request.executionId }
    );
    if (error || !data)
      throw new Error('Authorized CRM provider boundary failed');
    return data as AppointmentRecord;
  }
}
export function createGate4Runtime(db: SupabaseClient) {
  return createWhatsMediGate1ProductionRuntime({
    db,
    appointments: new Gate4AppointmentAdapter(db),
    operational: {
      finishRpc: 'finish_whatsmedi_gate4_action',
      async context(input, personId) {
        const { data, error } = await db.rpc('whatsmedi_gate4_context', {
          p_account: input.contact.accountId,
          p_person: personId,
          p_contact: input.contact.externalContactId,
          p_provider: input.providerId,
          p_service: input.serviceId ?? null,
        });
        if (error || !data) throw new Error('Operational context denied');
        return data as Record<string, unknown>;
      },
    },
  });
}
