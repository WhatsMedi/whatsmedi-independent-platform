import { supabaseAdmin } from "@/lib/flows/admin-client";

export interface CreateAppointmentTransactionInput {
  accountId: string;
  contactId: string;
  personId?: string | null;
  providerId?: string | null;
  appointmentType: string;
  scheduledAt: string;
  notes?: string | null;
  metadata?: Record<string, unknown>;
}

export async function createAppointmentTransaction(
  input: CreateAppointmentTransactionInput,
) {
  const { data, error } = await supabaseAdmin()
    .from("whatsmedi_appointments")
    .insert({
      account_id: input.accountId,
      contact_id: input.contactId,
      person_id: input.personId ?? null,
      provider_id: input.providerId ?? null,
      appointment_type: input.appointmentType,
      status: "scheduled",
      scheduled_at: input.scheduledAt,
      notes: input.notes ?? null,
      metadata: input.metadata ?? {},
    })
    .select("*")
    .single();

  if (error) {
    throw new Error(`APPOINTMENT_CREATE_FAILED: ${error.message}`);
  }

  return data;
}
