-- Durable private synthetic workspace owned by WhatsMedi.
-- Service-role only: the API enforces tenant/session/consent ownership.
create table if not exists public.whatsmedi_workspace_conversations (
  id uuid primary key,
  tenant_id text not null,
  subject_id text not null,
  title text not null,
  status text not null default 'open' check (status = 'open'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, tenant_id, subject_id)
);

create table if not exists public.whatsmedi_workspace_messages (
  id uuid primary key,
  conversation_id uuid not null references public.whatsmedi_workspace_conversations(id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null,
  correlation_id text,
  created_at timestamptz not null default now()
);

create table if not exists public.whatsmedi_workspace_idempotency (
  idempotency_key text primary key,
  conversation_id uuid not null references public.whatsmedi_workspace_conversations(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.whatsmedi_workspace_sessions (
  id text primary key,
  tenant_id text not null,
  subject_id text not null,
  consent_active boolean not null,
  revoked boolean not null default false,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_whatsmedi_workspace_conversations_owner
  on public.whatsmedi_workspace_conversations(tenant_id, subject_id, updated_at desc);
create index if not exists idx_whatsmedi_workspace_messages_conversation
  on public.whatsmedi_workspace_messages(conversation_id, created_at);
create index if not exists idx_whatsmedi_workspace_sessions_owner
  on public.whatsmedi_workspace_sessions(tenant_id, subject_id);

alter table public.whatsmedi_workspace_conversations enable row level security;
alter table public.whatsmedi_workspace_messages enable row level security;
alter table public.whatsmedi_workspace_idempotency enable row level security;
alter table public.whatsmedi_workspace_sessions enable row level security;
revoke all on public.whatsmedi_workspace_conversations from anon, authenticated;
revoke all on public.whatsmedi_workspace_messages from anon, authenticated;
revoke all on public.whatsmedi_workspace_idempotency from anon, authenticated;
revoke all on public.whatsmedi_workspace_sessions from anon, authenticated;
grant all on public.whatsmedi_workspace_conversations, public.whatsmedi_workspace_messages, public.whatsmedi_workspace_idempotency to service_role;
grant all on public.whatsmedi_workspace_sessions to service_role;

create or replace function public.whatsmedi_workspace_touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end;
$$;
drop trigger if exists whatsmedi_workspace_conversations_touch on public.whatsmedi_workspace_conversations;
create trigger whatsmedi_workspace_conversations_touch before update on public.whatsmedi_workspace_conversations
for each row execute function public.whatsmedi_workspace_touch_updated_at();
