import type {
  AppointmentAdapter,
  AppointmentBookingRequest,
  AppointmentRecord,
} from './healthcare-action-handlers';
import { createAppointmentTransaction } from '../crm/appointment-transaction';
import { createServiceRoleIdentityRepository } from '../identity/supabase-repository';
import { SupabaseIdentityRepository } from '../identity/supabase-repository';
import type { SupabaseClient } from '@supabase/supabase-js';

export class WhatsMediCrmAppointmentAdapter implements AppointmentAdapter {
  private readonly identityRepository;
  constructor(private readonly db?: SupabaseClient) {
    this.identityRepository = db ? new SupabaseIdentityRepository(db) : createServiceRoleIdentityRepository();
  }

  async create(request: AppointmentBookingRequest): Promise<AppointmentRecord> {
    if (
      !request.accountId ||
      !request.appointmentType ||
      !request.scheduledAt
    ) {
      throw new Error(
        'accountId, appointmentType and scheduledAt are required for CRM appointment execution.'
      );
    }

    const mapping = await this.identityRepository.findMappingByPersonId(
      request.accountId,
      request.personId
    );

    if (!mapping) {
      throw new Error(
        `No WhatsMedi contact mapping found for person ${request.personId}.`
      );
    }

    // Current mappings are channel-neutral. The fallback retains read-only
    // compatibility with an archived fixture row without reintroducing any
    // legacy runtime dependency.
    const contactId = mapping.externalContactId ?? mapping.wacrmContactId;
    if (request.contactId && request.contactId !== contactId) {
      throw new Error(
        'Contact does not match the account-scoped person mapping.'
      );
    }
    if (request.executionId) {
      if (!this.db) throw new Error('Durable appointment execution requires its database client.');
      const { data, error } = await this.db.rpc('create_whatsmedi_action_appointment', { p_execution_id: request.executionId });
      if (error || !data) throw new Error('Durable appointment request failed: ' + (error?.message ?? 'missing result'));
      return data as AppointmentRecord;
    }

    if (!contactId) {
      throw new Error(
        `No WhatsMedi contact ID available for person ${request.personId}.`
      );
    }

    const appointment = await createAppointmentTransaction({
      accountId: request.accountId,
      contactId,
      personId: request.personId,
      providerId: request.providerId,
      appointmentType: request.appointmentType,
      scheduledAt: request.scheduledAt,
      metadata: {
        source: 'medcaregpt',
      },
    });

    return {
      appointmentId: appointment.id,
      providerId: request.providerId,
      personId: request.personId,
      // A CRM row records a request; only the healthcare provider can confirm it.
      status: 'pending',
      requestedDate: request.requestedDate,
      requestedTime: request.requestedTime,
    };
  }
}
