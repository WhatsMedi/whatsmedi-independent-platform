-- WhatsMedi Gate 2 transaction persistence
-- Appointment -> Follow-up -> Outcome
-- These are operational CRM journey records.
-- Separate from MedCareGPT healthcare action execution.

create table if not exists public.whatsmedi_appointments (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null,
  contact_id uuid not null,
  person_id uuid null,
  provider_id uuid null,
  appointment_type text not null,
  status text not null default 'scheduled',
  scheduled_at timestamptz not null,
  notes text null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint whatsmedi_appointments_status_chk
    check (status in ('scheduled','confirmed','completed','cancelled','no_show')),

  constraint whatsmedi_appointments_type_chk
    check (length(trim(appointment_type)) > 0)
);

create index if not exists idx_whatsmedi_appointments_account
  on public.whatsmedi_appointments(account_id);

create index if not exists idx_whatsmedi_appointments_contact
  on public.whatsmedi_appointments(contact_id);

create index if not exists idx_whatsmedi_appointments_person
  on public.whatsmedi_appointments(person_id);

create index if not exists idx_whatsmedi_appointments_scheduled
  on public.whatsmedi_appointments(scheduled_at);


create table if not exists public.whatsmedi_follow_ups (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null,
  contact_id uuid not null,
  person_id uuid null,
  crm_action_id uuid null,
  appointment_id uuid null,
  follow_up_type text not null,
  status text not null default 'scheduled',
  scheduled_at timestamptz not null,
  completed_at timestamptz null,
  notes text null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint whatsmedi_follow_ups_status_chk
    check (status in ('scheduled','completed','cancelled')),

  constraint whatsmedi_follow_ups_type_chk
    check (length(trim(follow_up_type)) > 0)
);

create index if not exists idx_whatsmedi_follow_ups_account
  on public.whatsmedi_follow_ups(account_id);

create index if not exists idx_whatsmedi_follow_ups_contact
  on public.whatsmedi_follow_ups(contact_id);

create index if not exists idx_whatsmedi_follow_ups_scheduled
  on public.whatsmedi_follow_ups(scheduled_at);


create table if not exists public.whatsmedi_outcomes (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null,
  contact_id uuid not null,
  person_id uuid null,
  appointment_id uuid null,
  follow_up_id uuid null,
  outcome_type text not null,
  result text not null,
  status text not null default 'recorded',
  occurred_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint whatsmedi_outcomes_status_chk
    check (status in ('recorded','closed')),

  constraint whatsmedi_outcomes_type_chk
    check (length(trim(outcome_type)) > 0),

  constraint whatsmedi_outcomes_result_chk
    check (length(trim(result)) > 0)
);

create index if not exists idx_whatsmedi_outcomes_account
  on public.whatsmedi_outcomes(account_id);

create index if not exists idx_whatsmedi_outcomes_contact
  on public.whatsmedi_outcomes(contact_id);

create index if not exists idx_whatsmedi_outcomes_appointment
  on public.whatsmedi_outcomes(appointment_id);

create index if not exists idx_whatsmedi_outcomes_follow_up
  on public.whatsmedi_outcomes(follow_up_id);
