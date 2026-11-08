create table if not exists public.whatsmedi_ai_clinic_builder_projects (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  owner_user_id uuid not null references auth.users(id) on delete restrict,
  template_key text not null check (template_key = 'synthetic-clinic-assistant'),
  template_version integer not null check (template_version = 1),
  configuration jsonb not null,
  build_status text not null check (build_status in ('validated','failed')),
  provenance jsonb not null default '{}'::jsonb,
  test_results jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, account_id)
);

create table if not exists public.whatsmedi_ai_clinic_builder_versions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null,
  account_id uuid not null references public.accounts(id) on delete cascade,
  version integer not null check (version >= 1),
  configuration jsonb not null,
  validation_status text not null check (validation_status in ('passed','failed')),
  actor_user_id uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (project_id, version),
  foreign key (project_id, account_id) references public.whatsmedi_ai_clinic_builder_projects(id, account_id) on delete cascade
);

create table if not exists public.whatsmedi_ai_clinic_builder_idempotency (
  account_id uuid not null references public.accounts(id) on delete cascade,
  idempotency_key text not null,
  project_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (account_id, idempotency_key),
  foreign key (project_id, account_id) references public.whatsmedi_ai_clinic_builder_projects(id, account_id) on delete cascade
);

alter table public.whatsmedi_ai_clinic_builder_projects enable row level security;
alter table public.whatsmedi_ai_clinic_builder_versions enable row level security;
alter table public.whatsmedi_ai_clinic_builder_idempotency enable row level security;

create policy whatsmedi_ai_clinic_builder_projects_owner on public.whatsmedi_ai_clinic_builder_projects
  for all to authenticated using (account_id = (select p.account_id from public.profiles p where p.user_id = auth.uid() and p.account_role::text in ('owner','admin')) and owner_user_id = auth.uid())
  with check (account_id = (select p.account_id from public.profiles p where p.user_id = auth.uid() and p.account_role::text in ('owner','admin')) and owner_user_id = auth.uid());
create policy whatsmedi_ai_clinic_builder_versions_owner on public.whatsmedi_ai_clinic_builder_versions
  for all to authenticated using (account_id = (select p.account_id from public.profiles p where p.user_id = auth.uid() and p.account_role::text in ('owner','admin')) and actor_user_id = auth.uid())
  with check (account_id = (select p.account_id from public.profiles p where p.user_id = auth.uid() and p.account_role::text in ('owner','admin')) and actor_user_id = auth.uid());
create policy whatsmedi_ai_clinic_builder_idempotency_owner on public.whatsmedi_ai_clinic_builder_idempotency
  for all to authenticated using (account_id = (select p.account_id from public.profiles p where p.user_id = auth.uid() and p.account_role::text in ('owner','admin')))
  with check (account_id = (select p.account_id from public.profiles p where p.user_id = auth.uid() and p.account_role::text in ('owner','admin')));

revoke all on public.whatsmedi_ai_clinic_builder_projects from public;
revoke all on public.whatsmedi_ai_clinic_builder_versions from public;
revoke all on public.whatsmedi_ai_clinic_builder_idempotency from public;
grant select, insert, update on public.whatsmedi_ai_clinic_builder_projects to authenticated;
grant select, insert on public.whatsmedi_ai_clinic_builder_versions to authenticated;
grant select, insert on public.whatsmedi_ai_clinic_builder_idempotency to authenticated;
