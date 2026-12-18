-- REVIEW CANDIDATE ONLY: not an approved Supabase migration.
-- Private publication preparation. Does not modify activation constraints,
-- expose a public route, set public_listing_enabled, or enable regulated services.
begin;
create function public.whatsmedi_valid_publication_details(p_details jsonb)
returns boolean language plpgsql immutable security invoker set search_path=pg_catalog,pg_temp as $publication_details$
declare entry record; value_text text;
begin
  if p_details is null or jsonb_typeof(p_details)<>'object' then return false; end if;
  for entry in select key,value from jsonb_each(p_details) loop
    if entry.key not in ('speciality','qualifications','registration','services','hours','fees','practiceAddress','accessibility') or jsonb_typeof(entry.value)<>'string' then return false; end if;
    value_text:=entry.value #>> '{}';
    if char_length(value_text) not between 1 and 160 or value_text<>btrim(value_text) or value_text~'[[:cntrl:]<>]' or position(chr(8232) in value_text)>0 or position(chr(8233) in value_text)>0 then return false; end if;
  end loop;
  return true;
end $publication_details$;
revoke all on function public.whatsmedi_valid_publication_details(jsonb) from public,anon,authenticated;
grant execute on function public.whatsmedi_valid_publication_details(jsonb) to service_role;
create table public.whatsmedi_provider_publication_drafts (
  account_id uuid not null,
  provider_id uuid not null,
  public_id text not null unique default replace(gen_random_uuid()::text, '-', '')
    check (public_id ~ '^[0-9a-f]{32}$'),
  display_name text not null check (char_length(display_name) between 2 and 120
    and display_name = btrim(display_name) and display_name !~ '[[:cntrl:]<>]'),
  provider_type text not null check (provider_type in ('DOCTOR','CLINIC','HOSPITAL')),
  details jsonb not null default '{}'::jsonb check (public.whatsmedi_valid_publication_details(details)),
  revision integer not null check (revision > 0),
  state text not null check (state in ('draft','consented','approved','withdrawn')),
  consent_revision integer,
  approved_revision integer,
  reviewer_id uuid references auth.users(id),
  updated_at timestamptz not null default now(),
  primary key(account_id,provider_id),
  foreign key(account_id,provider_id) references public.whatsmedi_providers(account_id,id),
  check (
    (state in ('draft','withdrawn') and consent_revision is null and approved_revision is null and reviewer_id is null)
    or (state='consented' and consent_revision is not null and consent_revision=revision and approved_revision is null and reviewer_id is null)
    or (state='approved' and consent_revision is not null and consent_revision=revision and approved_revision is not null and approved_revision=revision and reviewer_id is not null)
  )
);
alter table public.whatsmedi_provider_publication_drafts enable row level security;
revoke all on public.whatsmedi_provider_publication_drafts from public, anon, authenticated;
grant select,insert,update on public.whatsmedi_provider_publication_drafts to service_role;

-- Existing provider row lock serialises these transitions with verification.
-- The authenticated application must supply the server-resolved actor/account,
-- never accept these authority identifiers from a client request body.
create function public.whatsmedi_prepare_provider_publication(
  p_account uuid,p_actor uuid,p_provider uuid,p_action text,p_expected_revision integer,
  p_display_name text default null,p_details jsonb default null
) returns jsonb language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare
  owner_id uuid;
  professional_state text;
  expiry timestamptz;
  profile_type text;
  profile_state text;
  verification_state text;
  actor_role text;
  d public.whatsmedi_provider_publication_drafts%rowtype;
  has_draft boolean;
begin
  if p_action is null or p_action not in ('save','consent','approve','withdraw') or p_expected_revision is null or p_expected_revision<0 then
    raise exception 'Unsupported publication command' using errcode='22023';
  end if;
  if p_action <> 'save' and (p_display_name is not null or p_details is not null) then
    raise exception 'Unexpected publication fields' using errcode='22023';
  end if;
  select account_role::text into actor_role from public.profiles where account_id=p_account and user_id=p_actor;
  if actor_role is null or actor_role not in ('owner','admin') then
    raise exception 'Publication account membership required' using errcode='42501';
  end if;
  select user_id,professional_verification::text,verification_expires_at into owner_id,professional_state,expiry
    from public.whatsmedi_providers where account_id=p_account and id=p_provider for update;
  if owner_id is null then raise exception 'Provider outside account' using errcode='42501'; end if;
  if (p_action='approve' and owner_id=p_actor) or (p_action<>'approve' and owner_id<>p_actor) then
    raise exception 'Independent review or provider ownership required' using errcode='42501';
  end if;
  select provider_type,lifecycle_state,verification_status into profile_type,profile_state,verification_state
    from public.whatsmedi_provider_activation_profiles where account_id=p_account and provider_id=p_provider for update;
  if profile_type is null or profile_type not in ('DOCTOR','CLINIC','HOSPITAL') then
    raise exception 'Unsupported provider profile' using errcode='42501';
  end if;
  -- Withdrawal is always permitted for the owner, including when suspended.
  if p_action<>'withdraw' and (profile_state is distinct from 'pending_review' or verification_state is distinct from 'verified' or professional_state is distinct from 'verified' or expiry is null or expiry<=clock_timestamp()) then
    raise exception 'Current provider verification required' using errcode='42501';
  end if;
  select * into d from public.whatsmedi_provider_publication_drafts where account_id=p_account and provider_id=p_provider for update;
  has_draft:=found;
  if p_expected_revision<>coalesce(d.revision,0) then raise exception 'Stale publication revision' using errcode='23505'; end if;
  if p_action='save' then
    if p_display_name is null or char_length(p_display_name) not between 2 and 120 or p_display_name<>btrim(p_display_name) or p_display_name~'[[:cntrl:]<>]' then
      raise exception 'Invalid display name' using errcode='22023';
    end if;
    if not public.whatsmedi_valid_publication_details(coalesce(p_details,'{}'::jsonb)) then raise exception 'Invalid publication details' using errcode='22023'; end if;
    -- Every edit requires fresh consent and approval, even if text matches.
    if has_draft then
      update public.whatsmedi_provider_publication_drafts set display_name=p_display_name,provider_type=profile_type,details=coalesce(p_details,'{}'::jsonb),
        revision=revision+1,state='draft',consent_revision=null,approved_revision=null,reviewer_id=null,updated_at=clock_timestamp()
        where account_id=p_account and provider_id=p_provider returning * into d;
    else
      insert into public.whatsmedi_provider_publication_drafts(account_id,provider_id,display_name,provider_type,details,revision,state)
        values(p_account,p_provider,p_display_name,profile_type,coalesce(p_details,'{}'::jsonb),1,'draft') returning * into d;
    end if;
  else
    if not has_draft then raise exception 'Publication draft required' using errcode='22023'; end if;
    if p_action='consent' and d.state='draft' and d.provider_type=profile_type then
      update public.whatsmedi_provider_publication_drafts set state='consented',consent_revision=revision,updated_at=clock_timestamp()
        where account_id=p_account and provider_id=p_provider returning * into d;
    elsif p_action='approve' and d.state='consented' and d.consent_revision=d.revision and d.provider_type=profile_type then
      update public.whatsmedi_provider_publication_drafts set state='approved',approved_revision=revision,reviewer_id=p_actor,updated_at=clock_timestamp()
        where account_id=p_account and provider_id=p_provider returning * into d;
    elsif p_action='withdraw' and d.state<>'withdrawn' then
      update public.whatsmedi_provider_publication_drafts set state='withdrawn',revision=revision+1,
        consent_revision=null,approved_revision=null,reviewer_id=null,updated_at=clock_timestamp()
        where account_id=p_account and provider_id=p_provider returning * into d;
    else
      raise exception 'Invalid publication state transition' using errcode='22023';
    end if;
  end if;
  insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
    values(p_account,gen_random_uuid()::text,'provider.publication.'||p_action,
      jsonb_build_object('actorId',p_actor,'providerId',p_provider,'revision',d.revision,'state',d.state,'publicListingEnabled',false));
  return jsonb_build_object('revision',d.revision,'state',d.state,'publicListingEnabled',false);
end $$;
revoke all on function public.whatsmedi_prepare_provider_publication(uuid,uuid,uuid,text,integer,text,jsonb) from public,anon,authenticated;
grant execute on function public.whatsmedi_prepare_provider_publication(uuid,uuid,uuid,text,integer,text,jsonb) to service_role;
commit;
