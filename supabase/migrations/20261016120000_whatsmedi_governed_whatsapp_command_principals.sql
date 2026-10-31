-- Forward-only, server-managed command principal and receipt ledger.
-- This migration deliberately creates no self-enrolment path and grants no
-- browser/Data API access. Application code must obtain a fresh, branded
-- AccountAuthorization before it can use a binding.
begin;

create table public.whatsmedi_whatsapp_command_principals (
  id uuid primary key default gen_random_uuid(),
  whatsapp_sender_ref text not null check (length(trim(whatsapp_sender_ref)) between 8 and 512),
  account_id uuid not null references public.accounts(id),
  user_id uuid not null references auth.users(id),
  tenant_scope text not null check (length(trim(tenant_scope)) between 1 and 160),
  binding_purpose text not null check (binding_purpose = 'governed_healthcare_commands'),
  command_capabilities text[] not null check (cardinality(command_capabilities) > 0),
  enrolment_approval_ref text not null check (length(trim(enrolment_approval_ref)) between 8 and 256),
  policy_version text not null check (length(trim(policy_version)) between 1 and 80),
  audit_reference text not null check (length(trim(audit_reference)) between 8 and 256),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id),
  revocation_reason text,
  check (expires_at > created_at),
  check ((revoked_at is null and revoked_by is null) or revoked_at is not null)
);

-- A sender can have one active governed-command principal at a time. Changing
-- account, scope, or capabilities requires an explicit revocation and a new
-- independently approved enrolment record.
create unique index whatsmedi_whatsapp_command_principal_active_sender
  on public.whatsmedi_whatsapp_command_principals (whatsapp_sender_ref, binding_purpose)
  where revoked_at is null;
create index whatsmedi_whatsapp_command_principal_account
  on public.whatsmedi_whatsapp_command_principals (account_id, user_id)
  where revoked_at is null;

create table public.whatsmedi_whatsapp_command_receipts (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id),
  principal_id uuid references public.whatsmedi_whatsapp_command_principals(id),
  authenticated_origin text not null check (authenticated_origin = 'meta_webhook'),
  message_id text not null check (length(trim(message_id)) between 1 and 512),
  command_version text not null check (length(trim(command_version)) between 1 and 80),
  command_fingerprint text not null check (command_fingerprint ~ '^[a-f0-9]{64}$'),
  status text not null check (status in ('claimed', 'completed', 'denied', 'unsupported', 'failed')),
  outcome_code text,
  audit_correlation_id text not null check (length(trim(audit_correlation_id)) between 1 and 256),
  received_at timestamptz not null default now(),
  completed_at timestamptz,
  retain_until timestamptz not null default (now() + interval '90 days'),
  check (retain_until > received_at),
  check ((status = 'claimed' and completed_at is null) or (status <> 'claimed' and completed_at is not null))
);

-- Webhook delivery deduplication remains separate. This protects governed
-- command execution against replay and conflicting payload reuse per tenant.
create unique index whatsmedi_whatsapp_command_receipt_message
  on public.whatsmedi_whatsapp_command_receipts (account_id, authenticated_origin, message_id);
create index whatsmedi_whatsapp_command_receipt_retention
  on public.whatsmedi_whatsapp_command_receipts (retain_until);

alter table public.whatsmedi_whatsapp_command_principals enable row level security;
alter table public.whatsmedi_whatsapp_command_receipts enable row level security;
revoke all on table public.whatsmedi_whatsapp_command_principals from public, anon, authenticated;
revoke all on table public.whatsmedi_whatsapp_command_receipts from public, anon, authenticated;
grant select, insert, update on table public.whatsmedi_whatsapp_command_principals to service_role;
grant select, insert, update on table public.whatsmedi_whatsapp_command_receipts to service_role;

comment on table public.whatsmedi_whatsapp_command_principals is
  'Server-managed WhatsApp sender bindings; not an identity or self-enrolment API.';
comment on table public.whatsmedi_whatsapp_command_receipts is
  'Tenant-scoped governed-command receipt ledger; no clinical payloads are stored.';

commit;
