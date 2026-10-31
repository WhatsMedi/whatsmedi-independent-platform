-- WhatsMedi Gate 2
-- CRM Action operational persistence contract.
--
-- Purpose:
--   A CRM Action is an operational task attached to a real CRM person/contact.
--
-- Gate 2 proof:
--   REAL POST -> INSERT -> READ-BACK -> DELETE.
--
-- This is deliberately separate from MedCareGPT Action Engine actions.

create table if not exists public.whatsmedi_crm_actions (
  id uuid primary key default gen_random_uuid(),

  account_id uuid not null references public.accounts(id) on delete cascade,
  contact_id uuid not null,

  action_type text not null,
  title text not null,
  status text not null default 'open',

  due_at timestamptz null,
  completed_at timestamptz null,

  metadata jsonb not null default '{}'::jsonb,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint whatsmedi_crm_actions_status_chk
    check (status in ('open', 'in_progress', 'completed', 'cancelled')),

  constraint whatsmedi_crm_actions_type_chk
    check (length(trim(action_type)) > 0),

  constraint whatsmedi_crm_actions_title_chk
    check (length(trim(title)) > 0)
);

create index if not exists idx_whatsmedi_crm_actions_account
  on public.whatsmedi_crm_actions(account_id);

create index if not exists idx_whatsmedi_crm_actions_contact
  on public.whatsmedi_crm_actions(contact_id);

create index if not exists idx_whatsmedi_crm_actions_status
  on public.whatsmedi_crm_actions(status);

create index if not exists idx_whatsmedi_crm_actions_due
  on public.whatsmedi_crm_actions(due_at);

-- Keep the action tenant-bound to the referenced CRM contact.
create unique index if not exists uq_contacts_account_id_id
  on public.contacts (account_id, id);

alter table public.whatsmedi_crm_actions
  add constraint whatsmedi_crm_actions_contact_account_fk
  foreign key (account_id, contact_id)
  references public.contacts (account_id, id)
  on delete cascade;

alter table public.whatsmedi_crm_actions enable row level security;

drop policy if exists whatsmedi_crm_actions_select on public.whatsmedi_crm_actions;
create policy whatsmedi_crm_actions_select
  on public.whatsmedi_crm_actions for select
  to authenticated
  using (is_account_member(account_id));

drop policy if exists whatsmedi_crm_actions_insert on public.whatsmedi_crm_actions;
create policy whatsmedi_crm_actions_insert
  on public.whatsmedi_crm_actions for insert
  to authenticated
  with check (is_account_member(account_id, 'agent'));

drop policy if exists whatsmedi_crm_actions_update on public.whatsmedi_crm_actions;
create policy whatsmedi_crm_actions_update
  on public.whatsmedi_crm_actions for update
  to authenticated
  using (is_account_member(account_id, 'agent'))
  with check (is_account_member(account_id, 'agent'));

drop policy if exists whatsmedi_crm_actions_delete on public.whatsmedi_crm_actions;
create policy whatsmedi_crm_actions_delete
  on public.whatsmedi_crm_actions for delete
  to authenticated
  using (is_account_member(account_id, 'agent'));

comment on table public.whatsmedi_crm_actions is
  'WhatsMedi Gate 2 operational CRM actions/tasks. Separate from MedCareGPT healthcare action execution.';
