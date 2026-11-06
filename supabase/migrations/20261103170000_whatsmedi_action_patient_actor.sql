-- Align the governed self-service action ledger with its existing consent
-- contract: a signed patient action has a canonical person actor, not an
-- authentication-user actor. Existing history is retained; new action rows
-- must satisfy the person foreign key. Remote application remains separately
-- gated behind a data-compatibility preflight.

ALTER TABLE public.whatsmedi_action_executions
  DROP CONSTRAINT IF EXISTS whatsmedi_action_executions_actor_id_fkey;

ALTER TABLE public.whatsmedi_action_executions
  ADD CONSTRAINT whatsmedi_action_executions_actor_person_id_fkey
  FOREIGN KEY (actor_id)
  REFERENCES public.whatsmedi_persons(id)
  NOT VALID;

