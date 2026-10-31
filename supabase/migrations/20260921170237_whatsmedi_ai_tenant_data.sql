-- WhatsMedi AI tenant configuration + usage ledger
--
-- SECURITY PRINCIPLES:
-- 1. Tenant/account scoped records.
-- 2. BYO secrets are stored only as encrypted ciphertext.
-- 3. Plaintext API keys are never persisted.
-- 4. Usage records are append-oriented.
-- 5. RLS is enabled on all WhatsMedi AI tables.

create table if not exists public.whatsmedi_ai_config (
  account_id uuid primary key,
  enabled boolean not null default true,
  mode text not null default 'managed'
    check (mode in ('managed', 'byo')),
  provider text not null default 'openai'
    check (provider in ('openai', 'google')),
  model text not null,
  encrypted_api_key text,
  monthly_token_limit bigint,
  monthly_cost_limit numeric(18,8),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint whatsmedi_ai_config_byo_key_check
    check (
      mode <> 'byo'
      or encrypted_api_key is not null
    )
);

create index if not exists idx_whatsmedi_ai_config_provider
  on public.whatsmedi_ai_config(provider);

create table if not exists public.whatsmedi_ai_usage (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null,
  correlation_id text not null,
  provider text not null
    check (provider in ('openai', 'google')),
  mode text not null
    check (mode in ('managed', 'byo')),
  model text not null,

  prompt_tokens bigint not null default 0,
  completion_tokens bigint not null default 0,
  total_tokens bigint not null default 0,

  estimated_cost numeric(18,8),
  currency text not null default 'USD',

  status text not null default 'completed'
    check (status in ('completed', 'failed')),

  created_at timestamptz not null default now()
);

create index if not exists idx_whatsmedi_ai_usage_account_created
  on public.whatsmedi_ai_usage(account_id, created_at desc);

create index if not exists idx_whatsmedi_ai_usage_correlation
  on public.whatsmedi_ai_usage(correlation_id);

create table if not exists public.whatsmedi_ai_audit (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null,
  correlation_id text,
  action text not null,
  provider text,
  mode text,
  model text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_whatsmedi_ai_audit_account_created
  on public.whatsmedi_ai_audit(account_id, created_at desc);

-- Updated-at trigger helper.
create or replace function public.whatsmedi_touch_ai_config_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_whatsmedi_ai_config_updated_at
  on public.whatsmedi_ai_config;

create trigger trg_whatsmedi_ai_config_updated_at
before update on public.whatsmedi_ai_config
for each row
execute function public.whatsmedi_touch_ai_config_updated_at();

-- RLS
alter table public.whatsmedi_ai_config enable row level security;
alter table public.whatsmedi_ai_usage enable row level security;
alter table public.whatsmedi_ai_audit enable row level security;

-- Service-role/server-side operations bypass RLS.
-- No permissive authenticated policies are created here.
-- Tenant-facing API routes must perform explicit account authorization
-- before reading/writing these tables.

comment on table public.whatsmedi_ai_config is
  'WhatsMedi tenant AI configuration. BYO keys are encrypted ciphertext only.';

comment on column public.whatsmedi_ai_config.encrypted_api_key is
  'Encrypted BYO provider secret. Never store plaintext provider keys.';

comment on table public.whatsmedi_ai_usage is
  'Per-request AI token and estimated cost ledger.';

comment on table public.whatsmedi_ai_audit is
  'AI configuration and execution audit trail.';
