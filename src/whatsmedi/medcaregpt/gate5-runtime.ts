import type { SupabaseClient } from '@supabase/supabase-js';
import { createWhatsMediGate1ProductionRuntime } from './gate-1-production-runtime';
import type {
  AppointmentAdapter,
  AppointmentBookingRequest,
  AppointmentRecord,
} from './healthcare-action-handlers';

export class Gate5AppointmentAdapter implements AppointmentAdapter {
  constructor(private readonly db: SupabaseClient) {}
  async create(request: AppointmentBookingRequest): Promise<AppointmentRecord> {
    if (!request.executionId)
      throw new Error('Durable ActionExecutor claim required');
    const { data, error } = await this.db.rpc(
      'create_whatsmedi_gate5_appointment',
      { p_execution_id: request.executionId }
    );
    if (error || !data)
      throw new Error(
        'Provider request denied: ' + (error?.message ?? 'missing result')
      );
    return data as AppointmentRecord;
  }
}
export function createGate5Runtime(db: SupabaseClient) {
  return createWhatsMediGate1ProductionRuntime({
    db,
    appointments: new Gate5AppointmentAdapter(db),
    operational: {
      workflow: 'gate5',
      finishRpc: 'finish_whatsmedi_gate5_action',
      async context(input, personId) {
        const { data, error } = await db.rpc('whatsmedi_gate5_context', {
          p_account: input.contact.accountId,
          p_person: personId,
          p_match: input.matchId,
        });
        if (error || !data)
          throw new Error('Current authorized Marketplace match required');
        if (
          data.providerId !== input.providerId ||
          data.serviceId !== input.serviceId ||
          data.serviceName !== input.appointmentType ||
          Date.parse(data.startsAt) !== Date.parse(input.scheduledAt)
        )
          throw new Error('Match substitution denied');
        return data;
      },
    },
  });
}
