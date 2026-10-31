import type { SupabaseClient } from '@supabase/supabase-js';
import type { AccountAuthorization } from '../operations/account-authorization';
import { patient360 } from '../operations/service';
import type { PersonId } from '../identity/types';
import { HealthOSService } from './service';
import { SupabaseHealthOSRepository } from './supabase-repository';
import { validatePerson } from './validation';

/** Adds the canonical durable health projection to the existing Patient 360. */
export async function patient360WithHealthOS(
  db: SupabaseClient,
  actor: AccountAuthorization,
  personId: string
) {
  validatePerson(personId);
  const view = await patient360(db, actor, personId);
  const healthOS = await new HealthOSService(
    new SupabaseHealthOSRepository(db)
  ).reconstruct(actor, personId as PersonId, 'care_coordination');
  return { ...view, healthOS };
}
