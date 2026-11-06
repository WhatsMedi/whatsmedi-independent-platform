begin;

create table public.whatsmedi_pharmacy_relationships (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null,
  customer_id uuid not null references auth.users(id),
  person_id uuid not null,
  provider_id uuid not null,
  state text not null check (state in ('SAVED','REMOVED')),
  preferred boolean not null default false,
  source text not null check (source in ('DISCOVERY','MARKETPLACE','SMART_MATCH','COMPLETED_REQUEST','MANUAL')),
  last_request_id uuid,
  last_completed_request_id uuid,
  removed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (account_id, person_id) references public.whatsmedi_person_accounts(account_id, person_id),
  foreign key (account_id, provider_id) references public.whatsmedi_providers(account_id, id),
  check ((state = 'REMOVED' and removed_at is not null and preferred = false) or (state = 'SAVED' and removed_at is null))
);

create unique index whatsmedi_pharmacy_relationships_active_unique
  on public.whatsmedi_pharmacy_relationships(account_id, customer_id, person_id, provider_id)
  where state = 'SAVED';
create unique index whatsmedi_pharmacy_relationships_one_preferred
  on public.whatsmedi_pharmacy_relationships(account_id, customer_id, person_id)
  where state = 'SAVED' and preferred;
create index whatsmedi_pharmacy_relationships_owner_idx
  on public.whatsmedi_pharmacy_relationships(account_id, customer_id, person_id, updated_at desc);

alter table public.whatsmedi_pharmacy_relationships enable row level security;
revoke all on public.whatsmedi_pharmacy_relationships from public, anon, authenticated;

commit;
