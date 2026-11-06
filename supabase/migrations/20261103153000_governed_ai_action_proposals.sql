-- Governed MedCareGPT action proposals.
--
-- This is intentionally additive. A proposal is not an action execution:
-- it records only a bounded request digest and a review decision. Existing
-- action/CRM/Health OS transactions remain the sole execution authorities.
begin;

create table public.whatsmedi_ai_action_proposals (
  id uuid primary key,
  account_id uuid not null references public.accounts(id),
  person_id uuid not null,
  proposer_id uuid not null references auth.users(id),
  reviewer_id uuid references auth.users(id),
  executor_id uuid references auth.users(id),
  source_event_id text not null check (length(source_event_id) between 1 and 160),
  request_id text not null check (length(request_id) between 1 and 160),
  action_id text not null check (length(action_id) between 1 and 160),
  capability text not null check (length(capability) between 1 and 160),
  purpose text not null check (purpose = 'care_coordination'),
  correlation_id text not null check (length(correlation_id) between 1 and 160),
  idempotency_key text not null check (length(idempotency_key) between 1 and 160),
  request_digest text not null check (request_digest ~ '^[a-f0-9]{64}$'),
  fingerprint text not null check (fingerprint ~ '^[a-f0-9]{64}$'),
  state text not null check (state in ('proposed','pending_review','approved','rejected','executed','failed','revoked','expired')),
  review_reason text,
  execution_reference text,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  submitted_at timestamptz,
  reviewed_at timestamptz,
  completed_at timestamptz,
  updated_at timestamptz not null default now(),
  foreign key (account_id, person_id)
    references public.whatsmedi_person_accounts(account_id, person_id),
  unique (account_id, proposer_id, idempotency_key),
  unique (account_id, proposer_id, source_event_id)
);

create index idx_whatsmedi_ai_action_proposals_review_queue
  on public.whatsmedi_ai_action_proposals(account_id, state, expires_at, created_at);
create index idx_whatsmedi_ai_action_proposals_person
  on public.whatsmedi_ai_action_proposals(account_id, person_id, id);

create table public.whatsmedi_ai_action_proposal_audit (
  id uuid primary key default extensions.uuid_generate_v4(),
  proposal_id uuid not null references public.whatsmedi_ai_action_proposals(id) on delete restrict,
  account_id uuid not null references public.accounts(id),
  actor_id uuid not null references auth.users(id),
  action text not null check (action in ('proposed','submitted','approved','rejected','executed','failed','revoked','expired','consent_revoked')),
  previous_state text,
  next_state text not null,
  correlation_id text not null,
  provenance jsonb not null,
  created_at timestamptz not null default now()
);

create index idx_whatsmedi_ai_action_proposal_audit_proposal
  on public.whatsmedi_ai_action_proposal_audit(account_id, proposal_id, created_at, id);

alter table public.whatsmedi_ai_action_proposals enable row level security;
alter table public.whatsmedi_ai_action_proposal_audit enable row level security;
revoke all on public.whatsmedi_ai_action_proposals from public, anon, authenticated;
revoke all on public.whatsmedi_ai_action_proposal_audit from public, anon, authenticated;
grant select, insert, update on public.whatsmedi_ai_action_proposals to service_role;
grant select, insert on public.whatsmedi_ai_action_proposal_audit to service_role;

create function public.whatsmedi_action_proposal_require(
  p_account uuid,
  p_actor uuid,
  p_person uuid,
  p_purpose text
) returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if p_purpose is distinct from 'care_coordination' then
    raise exception 'Care-coordination purpose required' using errcode = '42501';
  end if;
  perform 1 from public.profiles
    where account_id = p_account
      and user_id = p_actor
      and account_role::text in ('owner','admin');
  if not found then
    raise exception 'Independent clinical authority required' using errcode = '42501';
  end if;
  perform 1 from public.whatsmedi_person_accounts
    where account_id = p_account and person_id = p_person and status = 'active'
    for share;
  if not found then
    raise exception 'Active account person required' using errcode = '42501';
  end if;
  perform 1 from public.whatsmedi_person_authorizations
    where account_id = p_account and person_id = p_person
      and actor_type = 'provider' and actor_id = p_actor::text
      and purpose = p_purpose and status = 'active'
      and granted_at <= now() and (expires_at is null or expires_at > now())
    for share;
  if not found then
    raise exception 'Active purpose consent required' using errcode = '42501';
  end if;
end $$;

create function public.whatsmedi_action_proposal_json(
  p_row public.whatsmedi_ai_action_proposals
) returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select jsonb_build_object(
    'id', p_row.id, 'accountId', p_row.account_id, 'personId', p_row.person_id,
    'proposerId', p_row.proposer_id, 'reviewerId', p_row.reviewer_id,
    'executorId', p_row.executor_id, 'sourceEventId', p_row.source_event_id,
    'requestId', p_row.request_id, 'actionId', p_row.action_id,
    'capability', p_row.capability, 'purpose', p_row.purpose,
    'correlationId', p_row.correlation_id, 'idempotencyKey', p_row.idempotency_key,
    'requestDigest', p_row.request_digest, 'fingerprint', p_row.fingerprint,
    'state', p_row.state, 'reviewReason', p_row.review_reason,
    'executionReference', p_row.execution_reference, 'expiresAt', p_row.expires_at,
    'createdAt', p_row.created_at, 'submittedAt', p_row.submitted_at,
    'reviewedAt', p_row.reviewed_at, 'completedAt', p_row.completed_at,
    'updatedAt', p_row.updated_at
  )
$$;

create function public.whatsmedi_action_proposal_append_audit(
  p_proposal public.whatsmedi_ai_action_proposals,
  p_actor uuid,
  p_action text,
  p_previous_state text
) returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  insert into public.whatsmedi_ai_action_proposal_audit(
    proposal_id, account_id, actor_id, action, previous_state, next_state,
    correlation_id, provenance
  ) values (
    p_proposal.id, p_proposal.account_id, p_actor, p_action, p_previous_state,
    p_proposal.state, p_proposal.correlation_id,
    jsonb_build_object(
      'sourceEventId', p_proposal.source_event_id,
      'requestId', p_proposal.request_id,
      'actionId', p_proposal.action_id,
      'capability', p_proposal.capability,
      'purpose', p_proposal.purpose,
      'requestDigest', p_proposal.request_digest,
      'fingerprint', p_proposal.fingerprint,
      'idempotencyKey', p_proposal.idempotency_key
    )
  );
  insert into public.whatsmedi_ai_audit(account_id, correlation_id, action, metadata)
  values (
    p_proposal.account_id, p_proposal.correlation_id,
    'medcaregpt.proposal.' || p_action,
    jsonb_build_object(
      'proposalId', p_proposal.id,
      'actorId', p_actor,
      'previousState', p_previous_state,
      'nextState', p_proposal.state,
      'requestDigest', p_proposal.request_digest,
      'fingerprint', p_proposal.fingerprint
    )
  );
end $$;

create function public.whatsmedi_action_proposal_expire_or_revoke(
  p_row public.whatsmedi_ai_action_proposals,
  p_actor uuid
) returns public.whatsmedi_ai_action_proposals
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_row public.whatsmedi_ai_action_proposals := p_row;
  v_previous text;
begin
  if v_row.state in ('proposed','pending_review','approved') and v_row.expires_at <= now() then
    v_previous := v_row.state;
    update public.whatsmedi_ai_action_proposals
      set state = 'expired', updated_at = now()
      where id = v_row.id
      returning * into v_row;
    perform public.whatsmedi_action_proposal_append_audit(v_row, p_actor, 'expired', v_previous);
    return v_row;
  end if;
  if v_row.state in ('proposed','pending_review','approved') and not exists (
    select 1 from public.whatsmedi_person_authorizations
      where account_id = v_row.account_id and person_id = v_row.person_id
        and actor_type = 'provider' and actor_id = v_row.proposer_id::text
        and purpose = v_row.purpose and status = 'active'
        and granted_at <= now() and (expires_at is null or expires_at > now())
  ) then
    v_previous := v_row.state;
    update public.whatsmedi_ai_action_proposals
      set state = 'revoked', updated_at = now()
      where id = v_row.id
      returning * into v_row;
    perform public.whatsmedi_action_proposal_append_audit(v_row, p_actor, 'consent_revoked', v_previous);
  end if;
  return v_row;
end $$;

create function public.whatsmedi_create_action_proposal(
  p_account uuid,
  p_actor uuid,
  p_person uuid,
  p_proposal jsonb,
  p_fingerprint text
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_row public.whatsmedi_ai_action_proposals;
  v_inserted boolean := false;
begin
  perform public.whatsmedi_action_proposal_require(p_account, p_actor, p_person, p_proposal->>'purpose');
  if p_proposal->>'proposerId' is distinct from p_actor::text
     or p_proposal->>'personId' is distinct from p_person::text
     or p_proposal->>'accountId' is distinct from p_account::text
     or p_proposal->>'requestDigest' !~ '^[a-f0-9]{64}$'
     or p_fingerprint !~ '^[a-f0-9]{64}$'
     or coalesce(length(p_proposal->>'sourceEventId'), 0) not between 1 and 160
     or coalesce(length(p_proposal->>'requestId'), 0) not between 1 and 160
     or coalesce(length(p_proposal->>'actionId'), 0) not between 1 and 160
     or coalesce(length(p_proposal->>'capability'), 0) not between 1 and 160
     or coalesce(length(p_proposal->>'correlationId'), 0) not between 1 and 160
     or coalesce(length(p_proposal->>'idempotencyKey'), 0) not between 1 and 160
     or (p_proposal->>'expiresAt')::timestamptz <= now() then
    raise exception 'Invalid governed proposal' using errcode = '22023';
  end if;
  insert into public.whatsmedi_ai_action_proposals(
    id, account_id, person_id, proposer_id, source_event_id, request_id,
    action_id, capability, purpose, correlation_id, idempotency_key,
    request_digest, fingerprint, state, expires_at
  ) values (
    (p_proposal->>'id')::uuid, p_account, p_person, p_actor,
    p_proposal->>'sourceEventId', p_proposal->>'requestId',
    p_proposal->>'actionId', p_proposal->>'capability', p_proposal->>'purpose',
    p_proposal->>'correlationId', p_proposal->>'idempotencyKey',
    p_proposal->>'requestDigest', p_fingerprint, 'proposed',
    (p_proposal->>'expiresAt')::timestamptz
  ) on conflict (account_id, proposer_id, idempotency_key) do nothing
  returning * into v_row;
  if found then
    v_inserted := true;
  else
    select * into v_row from public.whatsmedi_ai_action_proposals
      where account_id = p_account and proposer_id = p_actor
        and idempotency_key = p_proposal->>'idempotencyKey'
      for share;
    if v_row.fingerprint <> p_fingerprint then
      raise exception 'Proposal idempotency conflict' using errcode = '23505';
    end if;
  end if;
  if v_inserted then
    perform public.whatsmedi_action_proposal_append_audit(v_row, p_actor, 'proposed', null);
  end if;
  return public.whatsmedi_action_proposal_json(v_row);
end $$;

create function public.whatsmedi_submit_action_proposal(
  p_account uuid,
  p_actor uuid,
  p_proposal uuid
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_row public.whatsmedi_ai_action_proposals; v_previous text;
begin
  select * into v_row from public.whatsmedi_ai_action_proposals
    where id = p_proposal and account_id = p_account for update;
  if not found or v_row.proposer_id <> p_actor then
    raise exception 'Proposal access denied' using errcode = '42501';
  end if;
  -- Check expiry/revocation before requiring the proposer\'s still-active
  -- consent so that loss of that consent is durably recorded rather than
  -- silently leaving a proposal actionable.
  v_row := public.whatsmedi_action_proposal_expire_or_revoke(v_row, p_actor);
  if v_row.state <> 'proposed' then return public.whatsmedi_action_proposal_json(v_row); end if;
  perform public.whatsmedi_action_proposal_require(p_account, p_actor, v_row.person_id, v_row.purpose);
  v_previous := v_row.state;
  update public.whatsmedi_ai_action_proposals
    set state = 'pending_review', submitted_at = now(), updated_at = now()
    where id = v_row.id returning * into v_row;
  perform public.whatsmedi_action_proposal_append_audit(v_row, p_actor, 'submitted', v_previous);
  return public.whatsmedi_action_proposal_json(v_row);
end $$;

create function public.whatsmedi_review_action_proposal(
  p_account uuid,
  p_actor uuid,
  p_proposal uuid,
  p_decision text,
  p_reason text
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_row public.whatsmedi_ai_action_proposals; v_previous text;
begin
  select * into v_row from public.whatsmedi_ai_action_proposals
    where id = p_proposal and account_id = p_account for update;
  if not found then raise exception 'Proposal access denied' using errcode = '42501'; end if;
  if p_actor = v_row.proposer_id then
    raise exception 'Independent reviewer required' using errcode = '42501';
  end if;
  if p_decision not in ('approved','rejected') or coalesce(length(trim(p_reason)), 0) not between 3 and 500 then
    raise exception 'Invalid review decision' using errcode = '22023';
  end if;
  perform public.whatsmedi_action_proposal_require(p_account, p_actor, v_row.person_id, v_row.purpose);
  v_row := public.whatsmedi_action_proposal_expire_or_revoke(v_row, p_actor);
  if v_row.state <> 'pending_review' then return public.whatsmedi_action_proposal_json(v_row); end if;
  v_previous := v_row.state;
  update public.whatsmedi_ai_action_proposals
    set state = p_decision, reviewer_id = p_actor, review_reason = p_reason,
        reviewed_at = now(), updated_at = now()
    where id = v_row.id returning * into v_row;
  perform public.whatsmedi_action_proposal_append_audit(v_row, p_actor, p_decision, v_previous);
  return public.whatsmedi_action_proposal_json(v_row);
end $$;

create function public.whatsmedi_complete_action_proposal(
  p_account uuid,
  p_actor uuid,
  p_proposal uuid,
  p_outcome text,
  p_execution_reference text
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_row public.whatsmedi_ai_action_proposals; v_previous text;
begin
  select * into v_row from public.whatsmedi_ai_action_proposals
    where id = p_proposal and account_id = p_account for update;
  if not found then raise exception 'Proposal access denied' using errcode = '42501'; end if;
  if p_outcome not in ('executed','failed') or coalesce(length(p_execution_reference), 0) not between 1 and 160 then
    raise exception 'Invalid proposal outcome' using errcode = '22023';
  end if;
  perform public.whatsmedi_action_proposal_require(p_account, p_actor, v_row.person_id, v_row.purpose);
  v_row := public.whatsmedi_action_proposal_expire_or_revoke(v_row, p_actor);
  if v_row.state <> 'approved' then return public.whatsmedi_action_proposal_json(v_row); end if;
  v_previous := v_row.state;
  update public.whatsmedi_ai_action_proposals
    set state = p_outcome, executor_id = p_actor,
        execution_reference = p_execution_reference, completed_at = now(), updated_at = now()
    where id = v_row.id returning * into v_row;
  perform public.whatsmedi_action_proposal_append_audit(v_row, p_actor, p_outcome, v_previous);
  return public.whatsmedi_action_proposal_json(v_row);
end $$;

create function public.whatsmedi_revoke_action_proposal(
  p_account uuid,
  p_actor uuid,
  p_proposal uuid,
  p_reason text
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_row public.whatsmedi_ai_action_proposals; v_previous text;
begin
  select * into v_row from public.whatsmedi_ai_action_proposals
    where id = p_proposal and account_id = p_account for update;
  if not found then raise exception 'Proposal access denied' using errcode = '42501'; end if;
  if p_actor <> v_row.proposer_id then
    perform public.whatsmedi_action_proposal_require(p_account, p_actor, v_row.person_id, v_row.purpose);
  else
    perform 1 from public.profiles where account_id = p_account and user_id = p_actor;
    if not found then raise exception 'Proposal access denied' using errcode = '42501'; end if;
  end if;
  if coalesce(length(trim(p_reason)), 0) not between 3 and 500 then
    raise exception 'Invalid revocation reason' using errcode = '22023';
  end if;
  if v_row.state not in ('proposed','pending_review','approved') then
    return public.whatsmedi_action_proposal_json(v_row);
  end if;
  v_previous := v_row.state;
  update public.whatsmedi_ai_action_proposals
    set state = 'revoked', review_reason = p_reason, updated_at = now()
    where id = v_row.id returning * into v_row;
  perform public.whatsmedi_action_proposal_append_audit(v_row, p_actor, 'revoked', v_previous);
  return public.whatsmedi_action_proposal_json(v_row);
end $$;

create function public.whatsmedi_read_action_proposal(
  p_account uuid,
  p_actor uuid,
  p_proposal uuid
) returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_row public.whatsmedi_ai_action_proposals;
begin
  select * into v_row from public.whatsmedi_ai_action_proposals
    where id = p_proposal and account_id = p_account for update;
  if not found then raise exception 'Proposal access denied' using errcode = '42501'; end if;
  perform public.whatsmedi_action_proposal_require(p_account, p_actor, v_row.person_id, v_row.purpose);
  v_row := public.whatsmedi_action_proposal_expire_or_revoke(v_row, p_actor);
  return public.whatsmedi_action_proposal_json(v_row);
end $$;

revoke all on function public.whatsmedi_action_proposal_require(uuid,uuid,uuid,text) from public, anon, authenticated;
revoke all on function public.whatsmedi_action_proposal_json(public.whatsmedi_ai_action_proposals) from public, anon, authenticated;
revoke all on function public.whatsmedi_action_proposal_append_audit(public.whatsmedi_ai_action_proposals,uuid,text,text) from public, anon, authenticated;
revoke all on function public.whatsmedi_action_proposal_expire_or_revoke(public.whatsmedi_ai_action_proposals,uuid) from public, anon, authenticated;
revoke all on function public.whatsmedi_create_action_proposal(uuid,uuid,uuid,jsonb,text) from public, anon, authenticated;
revoke all on function public.whatsmedi_submit_action_proposal(uuid,uuid,uuid) from public, anon, authenticated;
revoke all on function public.whatsmedi_review_action_proposal(uuid,uuid,uuid,text,text) from public, anon, authenticated;
revoke all on function public.whatsmedi_complete_action_proposal(uuid,uuid,uuid,text,text) from public, anon, authenticated;
revoke all on function public.whatsmedi_revoke_action_proposal(uuid,uuid,uuid,text) from public, anon, authenticated;
revoke all on function public.whatsmedi_read_action_proposal(uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function public.whatsmedi_create_action_proposal(uuid,uuid,uuid,jsonb,text) to service_role;
grant execute on function public.whatsmedi_submit_action_proposal(uuid,uuid,uuid) to service_role;
grant execute on function public.whatsmedi_review_action_proposal(uuid,uuid,uuid,text,text) to service_role;
grant execute on function public.whatsmedi_complete_action_proposal(uuid,uuid,uuid,text,text) to service_role;
grant execute on function public.whatsmedi_revoke_action_proposal(uuid,uuid,uuid,text) to service_role;
grant execute on function public.whatsmedi_read_action_proposal(uuid,uuid,uuid) to service_role;

comment on table public.whatsmedi_ai_action_proposals is
  'MedCareGPT metadata-only action proposals. Rows never authorize or execute a healthcare transaction.';
comment on table public.whatsmedi_ai_action_proposal_audit is
  'Immutable proposal state-transition provenance. Model text and healthcare payloads are excluded.';

commit;
