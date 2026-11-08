begin;

-- Tenant-scoped invitation FKs require the exact composite keys. The UUID
-- primary keys already make these pairs unique; explicit indexes let fresh
-- installs enforce the same cross-account boundary as the existing Preview.
create unique index if not exists wm_bridge_requests_id_account_unique
  on public.wm_bridge_requests(id, account_id);


create table public.wm_bridge_provider_invitations (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.wm_bridge_requests(id),
  account_id uuid not null,
  binding_id uuid not null,
  provider_id uuid not null,
  service_id uuid,
  state text not null default 'INVITED' check (state in ('INVITED','VIEWED','RESPONDED','DECLINED','TIMED_OUT','INELIGIBLE_BEFORE_SEND','CANCELLED')),
  idempotency_key text not null check (length(trim(idempotency_key)) between 8 and 200),
  availability text check (availability is null or availability in ('FULLY_AVAILABLE','PARTIALLY_AVAILABLE','UNAVAILABLE','CLARIFICATION_REQUIRED','DECLINED','TIMED_OUT')),
  response_reason text,
  sent_at timestamptz not null default now(),
  viewed_at timestamptz,
  responded_at timestamptz,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (binding_id, account_id) references public.wm_bridge_bindings(id, account_id),
  foreign key (request_id, account_id) references public.wm_bridge_requests(id, account_id),
  foreign key (provider_id, account_id) references public.whatsmedi_providers(id, account_id),
  check (state <> 'RESPONDED' or availability is not null)
);

create unique index wm_bridge_provider_invitations_active_unique
  on public.wm_bridge_provider_invitations(request_id, provider_id)
  where state not in ('DECLINED','TIMED_OUT','CANCELLED','INELIGIBLE_BEFORE_SEND');
create unique index wm_bridge_provider_invitations_idempotency_unique
  on public.wm_bridge_provider_invitations(account_id, idempotency_key);
create index wm_bridge_provider_invitations_provider_idx
  on public.wm_bridge_provider_invitations(account_id, provider_id, state, created_at desc);

alter table public.wm_bridge_provider_invitations enable row level security;
revoke all on public.wm_bridge_provider_invitations from public, anon, authenticated;

commit;
