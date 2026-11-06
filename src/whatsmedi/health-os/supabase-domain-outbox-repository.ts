import type { SupabaseClient } from '@supabase/supabase-js'

export class SupabaseDomainOutboxRepository {
  constructor(private readonly db: SupabaseClient) {}

  async claim(workerId: string, leaseSeconds = 300, eventType?: string) {
    const { data, error } = await this.db.rpc('whatsmedi_domain_outbox_claim', {
      p_worker_id: workerId,
      p_lease_seconds: leaseSeconds,
      p_event_type: eventType ?? null,
    })
    if (error) throw error
    return data
  }

  async commitRematch(eventId: string, workerId: string, intentId: string, providerId: string, serviceId: string) {
    const { data, error } = await this.db.rpc('whatsmedi_domain_outbox_commit_rematch', {
      p_event_id: eventId,
      p_worker_id: workerId,
      p_intent_id: intentId,
      p_provider_id: providerId,
      p_service_id: serviceId,
    })
    if (error) throw error
    return data
  }

  async fail(eventId: string, workerId: string, message: string) {
    const { data, error } = await this.db.rpc('whatsmedi_domain_outbox_fail', {
      p_event_id: eventId,
      p_worker_id: workerId,
      p_error: message,
    })
    if (error) throw error
    return data
  }
}
