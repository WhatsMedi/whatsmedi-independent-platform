/**
 * A duplicate request is successful only after the CRM bridge is confirmed.
 * This is a fail-closed response rule, not a replacement for durable retries.
 */
export function isConfirmedPharmacyIntake(status: string | null | undefined): boolean {
  return status === 'CRM_CREATED';
}
