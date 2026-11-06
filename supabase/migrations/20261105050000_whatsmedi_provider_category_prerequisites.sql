-- Local-only, forward-only prerequisites for the checksum-pinned Gate 5
-- category/service binding migration. This creates only the two missing
-- provider authority contracts; it does not provision a provider, grant
-- listing/regulated-service authority, or expose a browser-callable RPC.
begin;

-- Canonical taxonomy from the One Value foundation plus the universal
-- provider-activation extension. Gate 5 supplies its own policy-only codes.
create table if not exists public.whatsmedi_provider_types (
  code text primary key,
  label text not null
);

insert into public.whatsmedi_provider_types (code, label) values
  ('DOCTOR', 'Doctor'),
  ('CLINIC', 'Clinic'),
  ('HOSPITAL', 'Hospital'),
  ('DIAGNOSTIC_LAB', 'Diagnostic lab'),
  ('PHARMACY', 'Pharmacy'),
  ('HOMECARE', 'Homecare'),
  ('WELLNESS', 'Wellness'),
  ('IMAGING_CENTRE', 'Imaging centre'),
  ('DENTIST', 'Dentist'),
  ('PHYSIOTHERAPIST', 'Physiotherapist'),
  ('HOMECARE_AGENCY', 'Homecare agency'),
  ('NURSING_PROVIDER', 'Nursing provider'),
  ('MENTAL_HEALTH_PROFESSIONAL', 'Mental-health professional'),
  ('AMBULANCE_SERVICE', 'Ambulance service')
on conflict (code) do nothing;

-- The only lifecycle states are deliberately non-live. A later, separately
-- authorised contract remains responsible for credential review/verification.
create table if not exists public.whatsmedi_provider_activation_profiles (
  account_id uuid primary key references public.accounts(id),
  provider_id uuid not null unique,
  provider_type text not null references public.whatsmedi_provider_types(code),
  private_presence_path text not null unique
    check (private_presence_path ~ '^/provider/[0-9a-f-]{36}$'),
  lifecycle_state text not null
    check (lifecycle_state in ('pending_credentials', 'pending_review', 'paused')),
  public_listing_enabled boolean not null default false
    check (public_listing_enabled = false),
  regulated_services_enabled boolean not null default false
    check (regulated_services_enabled = false),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  verification_status text not null default 'pending_review'
    check (verification_status in ('pending_review', 'verified', 'suspended')),
  verification_decided_by uuid references auth.users(id),
  verification_decided_at timestamptz,
  verification_reason text,
  foreign key (account_id, provider_id)
    references public.whatsmedi_providers(account_id, id)
);

-- Permit a historical activation-profile table only when it can be brought to
-- the current non-live verification shape without weakening any existing row.
alter table public.whatsmedi_provider_activation_profiles
  add column if not exists verification_status text not null default 'pending_review'
    check (verification_status in ('pending_review', 'verified', 'suspended')),
  add column if not exists verification_decided_by uuid references auth.users(id),
  add column if not exists verification_decided_at timestamptz,
  add column if not exists verification_reason text;

-- Do not silently use a look-alike table with an incomplete authority shape.
do $$
declare
  required_column text;
begin
  foreach required_column in array array[
    'account_id',
    'provider_id',
    'provider_type',
    'private_presence_path',
    'lifecycle_state',
    'public_listing_enabled',
    'regulated_services_enabled',
    'verification_status'
  ] loop
    if not exists (
      select 1
        from information_schema.columns
       where table_schema = 'public'
         and table_name = 'whatsmedi_provider_activation_profiles'
         and column_name = required_column
    ) then
      raise exception 'Provider activation prerequisite is incomplete: missing %', required_column
        using errcode = '42501';
    end if;
  end loop;
end $$;

alter table public.whatsmedi_provider_types enable row level security;
alter table public.whatsmedi_provider_activation_profiles enable row level security;

revoke all on table public.whatsmedi_provider_types
  from public, anon, authenticated;
revoke all on table public.whatsmedi_provider_activation_profiles
  from public, anon, authenticated;
grant all on table public.whatsmedi_provider_types to service_role;
grant all on table public.whatsmedi_provider_activation_profiles to service_role;

commit;
