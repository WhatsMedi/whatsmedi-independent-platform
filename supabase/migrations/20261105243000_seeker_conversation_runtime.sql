begin;
create table public.whatsmedi_seeker_conversations (
  id uuid primary key default gen_random_uuid(), account_id uuid not null references public.accounts(id) on delete restrict,
  person_id uuid not null, auth_user_id uuid not null references auth.users(id) on delete restrict,
  status text not null default 'open' check (status in ('open','closed')), channel text not null default 'seeker' check (channel = 'seeker'),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (account_id, person_id) references public.whatsmedi_person_accounts(account_id, person_id) on delete restrict
);
create unique index whatsmedi_seeker_conversation_current on public.whatsmedi_seeker_conversations(account_id, auth_user_id, person_id) where status='open';
create table public.whatsmedi_seeker_turns (
  id uuid primary key default gen_random_uuid(), conversation_id uuid not null references public.whatsmedi_seeker_conversations(id) on delete cascade,
  role text not null check (role in ('user','assistant')), content text not null check (length(content) between 1 and 20000),
  idempotency_key text not null check (length(idempotency_key) between 8 and 200),
  report_id uuid references public.whatsmedi_care_reports(id) on delete set null, observation_id uuid references public.whatsmedi_health_observations(id) on delete set null,
  completion_id uuid references public.whatsmedi_care_completions(id) on delete set null, explanation_id uuid references public.whatsmedi_health_explanations(id) on delete set null,
  nba_id uuid references public.whatsmedi_next_best_actions(id) on delete set null, grounded boolean not null default false,
  safety_result text not null default 'safe' check (safety_result in ('safe','handoff','refused')), created_at timestamptz not null default now(), unique(conversation_id, role, idempotency_key)
);
create index whatsmedi_seeker_turns_conversation_created on public.whatsmedi_seeker_turns(conversation_id, created_at);
alter table public.whatsmedi_seeker_conversations enable row level security;
alter table public.whatsmedi_seeker_turns enable row level security;
revoke all on public.whatsmedi_seeker_conversations, public.whatsmedi_seeker_turns from public, anon, authenticated, service_role;
grant select, insert, update on public.whatsmedi_seeker_conversations, public.whatsmedi_seeker_turns to service_role;
-- The server-only seeker resolver reads the canonical binding; no client role
-- receives this grant and the binding table remains RLS/service-role-only.
grant select on public.whatsmedi_seeker_person_bindings to service_role;
commit;
