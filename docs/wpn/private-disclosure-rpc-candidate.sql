-- REVIEW CANDIDATE ONLY. Not an applied migration. Retail, private, technology-only.
-- Service role is the existing trusted server transport. No browser grants or definer escalation.
create table public.wpn_disclosure_draft_versions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null,
  provider_id uuid not null,
  version integer not null check (version > 0),
  command_key uuid not null,
  payload_digest text not null check (payload_digest ~ '^[a-f0-9]{64}$'),
  jurisdiction text not null check (jurisdiction = 'IN-UP'),
  category text not null check (category in ('retail','hospital_attached')),
  disclosure jsonb not null check (jsonb_typeof(disclosure) = 'object' and octet_length(disclosure::text) <= 64000),
  stock_rows jsonb not null check (jsonb_typeof(stock_rows) = 'array' and jsonb_array_length(stock_rows) <= 10000 and octet_length(stock_rows::text) <= 10000000),
  stock_observed_at timestamptz,
  created_at timestamptz not null default now(),
  check (jsonb_array_length(stock_rows) = 0 or stock_observed_at is not null),
  check (stock_observed_at is null or stock_observed_at <= created_at),
  unique(account_id, provider_id, version),
  unique(account_id, provider_id, command_key),
  foreign key(account_id, provider_id) references public.whatsmedi_providers(account_id,id)
);
alter table public.wpn_disclosure_draft_versions enable row level security;
alter table public.wpn_disclosure_draft_versions force row level security;
revoke all on public.wpn_disclosure_draft_versions from public, anon, authenticated, service_role;

grant select, insert on public.wpn_disclosure_draft_versions to service_role;

create function public.wpn_private_disclosure_v1(
  p_account uuid, p_actor uuid, p_action text, p_command uuid default null,
  p_expected integer default null, p_digest text default null,
  p_profile jsonb default null, p_stock jsonb default null, p_observed timestamptz default null
) returns jsonb language plpgsql security invoker set search_path=pg_catalog,pg_temp as $$
declare v_provider uuid; v_latest integer; v_row public.wpn_disclosure_draft_versions%rowtype; v_replay boolean:=false;
begin
  if p_action is null or p_action not in ('read','save') then raise exception 'INVALID_COMMAND' using errcode='22023'; end if;
  begin
  select p.id into strict v_provider from public.whatsmedi_providers p
    join public.whatsmedi_provider_activation_profiles a on a.account_id=p.account_id and a.provider_id=p.id
    join public.profiles m on m.account_id=p.account_id and m.user_id=p.user_id
    where p.account_id=p_account and p.user_id=p_actor and m.account_role in ('owner','admin')
    and a.provider_type='PHARMACY' and a.lifecycle_state in ('pending_credentials','pending_review','active')
    and a.public_listing_enabled=false and a.regulated_services_enabled=false
    for update of p,a,m;
  exception when no_data_found or too_many_rows then
    raise exception 'OWNED_PHARMACY_REQUIRED' using errcode='42501';
  end;
  if p_action='read' then
    select * into v_row from public.wpn_disclosure_draft_versions where account_id=p_account and provider_id=v_provider order by version desc limit 1;
    if not found then return null; end if;
  else
    if p_command is null or p_expected is null or p_expected<0 or p_expected>=2147483647 or p_digest is null or p_digest !~ '^[a-f0-9]{64}$'
       or p_profile is null or jsonb_typeof(p_profile)<>'object' or p_profile->>'category' is distinct from 'retail' or p_profile->>'jurisdiction' is distinct from 'IN-UP'
       or p_stock is null or jsonb_typeof(p_stock)<>'array' or p_observed is null or p_observed>now()
       then raise exception 'INVALID_COMMAND' using errcode='22023'; end if;
    if exists(select 1 from jsonb_object_keys(p_profile) k where k not in ('legalName','category','premisesAddress','district','pinCode','jurisdiction'))
       or exists(select 1 from jsonb_array_elements(p_stock) r where jsonb_typeof(r)<>'object' or jsonb_typeof(r->'medicine') is distinct from 'string' or length(trim(r->>'medicine')) not between 1 and 200 or coalesce(r->>'availability','') not in ('in_stock','out_of_stock') or (r - 'medicine' - 'availability')<>'{}'::jsonb)
       then raise exception 'INVALID_COMMAND' using errcode='22023'; end if;
    select * into v_row from public.wpn_disclosure_draft_versions where account_id=p_account and provider_id=v_provider and command_key=p_command;
    if found then
      if v_row.payload_digest is distinct from p_digest or v_row.disclosure is distinct from p_profile or v_row.stock_rows is distinct from p_stock or v_row.stock_observed_at is distinct from p_observed or v_row.version<>p_expected+1
         then raise exception 'COMMAND_CONFLICT' using errcode='23505'; end if;
      v_replay:=true;
    else
      select coalesce(max(version),0) into v_latest from public.wpn_disclosure_draft_versions where account_id=p_account and provider_id=v_provider;
      if v_latest<>p_expected then raise exception 'STALE_VERSION' using errcode='23505'; end if;
      insert into public.wpn_disclosure_draft_versions(account_id,provider_id,version,command_key,payload_digest,jurisdiction,category,disclosure,stock_rows,stock_observed_at)
      values(p_account,v_provider,p_expected+1,p_command,p_digest,'IN-UP','retail',p_profile,p_stock,p_observed) returning * into v_row;
    end if;
  end if;
  return jsonb_build_object('id',v_row.id,'version',v_row.version,'disclosure',v_row.disclosure,'stock',v_row.stock_rows,
    'observedAt',to_char(v_row.stock_observed_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'publicationAuthorized',false,'replayed',v_replay);
end $$;
revoke all on function public.wpn_private_disclosure_v1(uuid,uuid,text,uuid,integer,text,jsonb,jsonb,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.wpn_private_disclosure_v1(uuid,uuid,text,uuid,integer,text,jsonb,jsonb,timestamptz) to service_role;
