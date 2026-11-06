-- Forward-only, server-only Health Vault provenance contract.
--
-- This migration deliberately does not add a browser upload route.  The
-- current canonical identity boundary can safely derive a person only from a
-- verified channel or an existing server-side clinical authority.  A public
-- requester must never be able to supply an account, person, actor, storage
-- key, or extraction provenance and have it accepted as healthcare evidence.
begin;

-- The bucket has no browser access. A restrictive policy is deliberate: it
-- still blocks this bucket if another feature has a broad permissive Storage
-- policy for anon/authenticated roles. The later verified channel/WebView
-- integration must add no client-object policy here; server-side Storage is
-- the only supported path.
insert into storage.buckets(
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
values(
  'whatsmedi-health-vault-private',
  'whatsmedi-health-vault-private',
  false,
  10485760,
  array['application/pdf','image/png','image/jpeg']
)
on conflict(id) do nothing;

-- A collision with a pre-existing bucket must never silently inherit public
-- access or a broader MIME/size contract. Object-level Storage RLS policies
-- are separately verified before a hosted application, because this local
-- migration intentionally has no direct browser Storage grant.
do $$
declare
  v_public boolean;
  v_size integer;
  v_mimes text[];
begin
  select public,file_size_limit,allowed_mime_types
  into v_public,v_size,v_mimes
  from storage.buckets
  where id='whatsmedi-health-vault-private'
  for update;
  if not found
    or v_public is distinct from false
    or v_size is distinct from 10485760
    or v_mimes is distinct from array['application/pdf','image/png','image/jpeg'] then
    raise exception 'Health Vault bucket must be private with the approved MIME and size contract'
      using errcode='42501';
  end if;
end $$;

drop policy if exists whatsmedi_health_vault_deny_client_access on storage.objects;
create policy whatsmedi_health_vault_deny_client_access
on storage.objects
as restrictive
for all
to anon,authenticated
using (bucket_id <> 'whatsmedi-health-vault-private')
with check (bucket_id <> 'whatsmedi-health-vault-private');

create table public.whatsmedi_health_document_versions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id),
  person_id uuid not null,
  document_id uuid not null references public.whatsmedi_health_documents(id) on delete restrict,
  version_number integer not null check(version_number between 1 and 1000),
  storage_key text not null check(
    length(storage_key) between 20 and 512
    and storage_key !~ '(^/|://|(^|/)[.][.](/|$)|(^|/)public(/|$))'
  ),
  sha256 text not null check(sha256 ~ '^[a-f0-9]{64}$'),
  mime_type text not null check(mime_type in ('application/pdf','image/png','image/jpeg')),
  byte_size integer not null check(byte_size between 4 and 10485760),
  scan_status text not null default 'pending_scan'
    check(scan_status in ('pending_scan','clean','rejected','failed')),
  scan_reference text,
  scan_attested_by uuid references auth.users(id),
  scanned_at timestamptz,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  foreign key(account_id,person_id)
    references public.whatsmedi_person_accounts(account_id,person_id)
    on delete restrict,
  unique(document_id,version_number),
  unique(account_id,storage_key)
);

create table public.whatsmedi_health_document_pages (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id),
  person_id uuid not null,
  document_id uuid not null references public.whatsmedi_health_documents(id) on delete restrict,
  version_id uuid not null references public.whatsmedi_health_document_versions(id) on delete restrict,
  page_number integer not null check(page_number between 1 and 10000),
  page_sha256 text check(page_sha256 is null or page_sha256 ~ '^[a-f0-9]{64}$'),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  foreign key(account_id,person_id)
    references public.whatsmedi_person_accounts(account_id,person_id)
    on delete restrict,
  unique(version_id,page_number)
);

create table public.whatsmedi_health_document_extractions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id),
  person_id uuid not null,
  document_id uuid not null references public.whatsmedi_health_documents(id) on delete restrict,
  version_id uuid not null references public.whatsmedi_health_document_versions(id) on delete restrict,
  extractor_name text not null check(length(extractor_name) between 1 and 120),
  extractor_version text not null check(length(extractor_version) between 1 and 120),
  status text not null check(status in ('completed','failed')),
  subject_match_status text not null
    check(subject_match_status in ('unassessed','possible_mismatch','matched')),
  page_count integer not null check(page_count between 1 and 10000),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  foreign key(account_id,person_id)
    references public.whatsmedi_person_accounts(account_id,person_id)
    on delete restrict,
  unique(version_id,extractor_name,extractor_version)
);

create table public.whatsmedi_health_document_findings (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id),
  person_id uuid not null,
  document_id uuid not null references public.whatsmedi_health_documents(id) on delete restrict,
  version_id uuid not null references public.whatsmedi_health_document_versions(id) on delete restrict,
  extraction_id uuid not null references public.whatsmedi_health_document_extractions(id) on delete restrict,
  finding_type text not null check(finding_type in (
    'person','date','test_name','value','unit','printed_range','flag',
    'unreadable','ambiguous_field'
  )),
  label text not null check(length(label) between 1 and 240),
  value_text text check(value_text is null or length(value_text) <= 4000),
  value_numeric numeric check(value_numeric is null or abs(value_numeric) <= 9007199254740991),
  unit text check(unit is null or length(unit) <= 120),
  printed_range text check(printed_range is null or length(printed_range) <= 500),
  flag text check(flag is null or length(flag) <= 120),
  source_page integer not null check(source_page between 1 and 10000),
  source_locator jsonb not null check(
    jsonb_typeof(source_locator) = 'object'
    and octet_length(source_locator::text) between 2 and 2048
  ),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  foreign key(account_id,person_id)
    references public.whatsmedi_person_accounts(account_id,person_id)
    on delete restrict
);

create table public.whatsmedi_health_document_corrections (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id),
  person_id uuid not null,
  document_id uuid not null references public.whatsmedi_health_documents(id) on delete restrict,
  version_id uuid not null references public.whatsmedi_health_document_versions(id) on delete restrict,
  extraction_id uuid not null references public.whatsmedi_health_document_extractions(id) on delete restrict,
  finding_id uuid not null references public.whatsmedi_health_document_findings(id) on delete restrict,
  supersedes_correction_id uuid unique references public.whatsmedi_health_document_corrections(id) on delete restrict,
  corrected_label text not null check(length(corrected_label) between 1 and 240),
  corrected_value_text text check(corrected_value_text is null or length(corrected_value_text) <= 4000),
  corrected_value_numeric numeric check(corrected_value_numeric is null or abs(corrected_value_numeric) <= 9007199254740991),
  corrected_unit text check(corrected_unit is null or length(corrected_unit) <= 120),
  corrected_printed_range text check(corrected_printed_range is null or length(corrected_printed_range) <= 500),
  corrected_flag text check(corrected_flag is null or length(corrected_flag) <= 120),
  correction_reason text not null check(length(correction_reason) between 1 and 1000),
  corrected_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  foreign key(account_id,person_id)
    references public.whatsmedi_person_accounts(account_id,person_id)
    on delete restrict
);

-- A scanner authority is explicitly approved and revocable. The table has no
-- public management path: provisioning an authority remains a separate
-- server-side operational approval, rather than a caller-supplied claim.
create table public.whatsmedi_health_vault_scanner_authorities (
  authority_id text primary key check(authority_id ~ '^[a-z][a-z0-9_-]{2,119}$'),
  account_id uuid not null references public.accounts(id),
  -- A scanner authority names the only server-derived principal that may
  -- attest with it. An ordinary clinical actor cannot borrow its identifier.
  attestor_user_id uuid not null references auth.users(id),
  status text not null default 'active' check(status in ('active','revoked')),
  approved_by uuid not null references auth.users(id),
  approved_at timestamptz not null default now(),
  revoked_at timestamptz,
  check((status='active' and revoked_at is null) or (status='revoked' and revoked_at is not null)),
  check(attestor_user_id <> approved_by)
);

-- The general operational command ledger intentionally accepts broad payloads
-- for other domains. Health-document payloads may contain sensitive values,
-- so this narrow ledger retains only a canonical payload SHA-256 and result.
create table public.whatsmedi_health_vault_commands (
  account_id uuid not null references public.accounts(id),
  person_id uuid not null,
  command_key text not null check(length(command_key) between 8 and 200),
  actor_id uuid not null references auth.users(id),
  operation text not null check(operation in (
    'health_vault.register','health_vault.attest_scan','health_vault.add_page',
    'health_vault.record_extraction','health_vault.record_finding','health_vault.correct_finding'
  )),
  payload_sha256 text not null check(payload_sha256 ~ '^[a-f0-9]{64}$'),
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key(account_id,person_id,command_key),
  foreign key(account_id,person_id)
    references public.whatsmedi_person_accounts(account_id,person_id)
    on delete restrict
);

create index whatsmedi_health_document_versions_owner_idx
  on public.whatsmedi_health_document_versions(account_id,person_id,document_id,version_number);
create index whatsmedi_health_document_pages_owner_idx
  on public.whatsmedi_health_document_pages(account_id,person_id,version_id,page_number);
create index whatsmedi_health_document_extractions_owner_idx
  on public.whatsmedi_health_document_extractions(account_id,person_id,version_id,created_at);
create index whatsmedi_health_document_findings_owner_idx
  on public.whatsmedi_health_document_findings(account_id,person_id,extraction_id,source_page,created_at);
create index whatsmedi_health_document_corrections_owner_idx
  on public.whatsmedi_health_document_corrections(account_id,person_id,finding_id,created_at);
create index whatsmedi_health_vault_scanner_authorities_owner_idx
  on public.whatsmedi_health_vault_scanner_authorities(account_id,status,authority_id);

-- The raw evidence rows are append-only. A scan is the only mutable version
-- state, and may be attested exactly once from pending_scan by the server-only
-- mutation function below.
create function public.whatsmedi_health_vault_version_guard()
returns trigger
language plpgsql
set search_path=pg_catalog,pg_temp
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Health Vault document versions are append-only' using errcode='55000';
  end if;
  if old.account_id is distinct from new.account_id
    or old.person_id is distinct from new.person_id
    or old.document_id is distinct from new.document_id
    or old.version_number is distinct from new.version_number
    or old.storage_key is distinct from new.storage_key
    or old.sha256 is distinct from new.sha256
    or old.mime_type is distinct from new.mime_type
    or old.byte_size is distinct from new.byte_size
    or old.created_by is distinct from new.created_by
    or old.created_at is distinct from new.created_at then
    raise exception 'Health Vault document version evidence is immutable' using errcode='55000';
  end if;
  if old.scan_status <> 'pending_scan'
    or new.scan_status not in ('clean','rejected','failed')
    or nullif(trim(new.scan_reference),'') is null
    or new.scan_attested_by is null
    or new.scanned_at is null then
    raise exception 'Invalid Health Vault scan transition' using errcode='55000';
  end if;
  return new;
end $$;

create function public.whatsmedi_health_vault_immutable_row()
returns trigger
language plpgsql
set search_path=pg_catalog,pg_temp
as $$
begin
  raise exception 'Health Vault provenance is append-only' using errcode='55000';
end $$;

create trigger whatsmedi_health_document_versions_guard
before update or delete on public.whatsmedi_health_document_versions
for each row execute function public.whatsmedi_health_vault_version_guard();

create trigger whatsmedi_health_document_pages_immutable
before update or delete on public.whatsmedi_health_document_pages
for each row execute function public.whatsmedi_health_vault_immutable_row();

create trigger whatsmedi_health_document_extractions_immutable
before update or delete on public.whatsmedi_health_document_extractions
for each row execute function public.whatsmedi_health_vault_immutable_row();

create trigger whatsmedi_health_document_findings_immutable
before update or delete on public.whatsmedi_health_document_findings
for each row execute function public.whatsmedi_health_vault_immutable_row();

create trigger whatsmedi_health_document_corrections_immutable
before update or delete on public.whatsmedi_health_document_corrections
for each row execute function public.whatsmedi_health_vault_immutable_row();

alter table public.whatsmedi_health_document_versions enable row level security;
alter table public.whatsmedi_health_document_pages enable row level security;
alter table public.whatsmedi_health_document_extractions enable row level security;
alter table public.whatsmedi_health_document_findings enable row level security;
alter table public.whatsmedi_health_document_corrections enable row level security;
alter table public.whatsmedi_health_vault_scanner_authorities enable row level security;
alter table public.whatsmedi_health_vault_commands enable row level security;

revoke all on public.whatsmedi_health_document_versions,
  public.whatsmedi_health_document_pages,
  public.whatsmedi_health_document_extractions,
  public.whatsmedi_health_document_findings,
  public.whatsmedi_health_document_corrections,
  public.whatsmedi_health_vault_scanner_authorities,
  public.whatsmedi_health_vault_commands
from public,anon,authenticated,service_role;

-- One narrow command boundary owns every provenance write. It derives the
-- account and actor from the server-side caller, enforces existing clinical
-- consent, and never creates a Health OS fact or executes an AI/clinical
-- action merely because extraction data was recorded.
create function public.whatsmedi_health_vault_apply(
  p_account uuid,
  p_actor uuid,
  p_key text,
  p_operation text,
  p_payload jsonb,
  p_payload_sha256 text
)
returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,pg_temp
as $$
declare
  v_person uuid;
  v_document uuid;
  v_version uuid;
  v_extraction uuid;
  v_finding uuid;
  v_correction uuid;
  v_previous_correction uuid;
  v_prior public.whatsmedi_health_vault_commands%rowtype;
  v_result jsonb;
  v_document_type text;
  v_title text;
  v_storage_key text;
  v_mime text;
  v_sha256 text;
  v_bytes integer;
  v_scan_status text;
  v_page integer;
  v_page_count integer;
  v_value_numeric numeric;
  v_existing_count integer;
begin
  if p_key is null or length(p_key) not between 8 and 200
    or p_operation not in ('register','attest_scan','add_page','record_extraction','record_finding','correct_finding')
    or jsonb_typeof(p_payload) <> 'object'
    or p_payload_sha256 is null
    or p_payload_sha256 !~ '^[a-f0-9]{64}$'
    or coalesce(p_payload->>'personId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'Invalid Health Vault command' using errcode='22023';
  end if;
  v_person := (p_payload->>'personId')::uuid;
  perform public.whatsmedi_health_os_guard(p_account,p_actor,v_person,'care_coordination',true);
  perform pg_advisory_xact_lock(hashtextextended('health-vault:'||p_account::text||':'||v_person::text||':'||p_key,0));

  select * into v_prior
  from public.whatsmedi_health_vault_commands
  where account_id=p_account and person_id=v_person and command_key=p_key;
  if found then
    if v_prior.actor_id <> p_actor
      or v_prior.operation <> ('health_vault.'||p_operation)
      or v_prior.payload_sha256 <> p_payload_sha256 then
      raise exception 'Health Vault idempotency key conflict' using errcode='23505';
    end if;
    return v_prior.result || jsonb_build_object('replayed',true);
  end if;

  if p_operation='register' then
    v_document_type := p_payload->>'documentType';
    v_title := nullif(trim(p_payload->>'title'),'');
    v_storage_key := p_payload->>'storageKey';
    v_mime := p_payload->>'mimeType';
    v_sha256 := p_payload->>'sha256';
    if v_document_type not in ('report','prescription','diagnostic_document','other')
      or v_title is null or length(v_title)>240
      or v_storage_key !~ ('^health-vault/'||p_account::text||'/'||v_person::text||'/[0-9a-f-]{36}$')
      or v_mime not in ('application/pdf','image/png','image/jpeg')
      or v_sha256 !~ '^[a-f0-9]{64}$'
      or coalesce(p_payload->>'byteSize','') !~ '^[0-9]+$' then
      raise exception 'Invalid private document provenance' using errcode='22023';
    end if;
    v_bytes := (p_payload->>'byteSize')::integer;
    if v_bytes not between 4 and 10485760 then
      raise exception 'Invalid private document size' using errcode='22023';
    end if;
    if p_payload ? 'documentDate' and p_payload->>'documentDate' is not null
      and p_payload->>'documentDate' !~ '^\d{4}-\d\d-\d\d$' then
      raise exception 'Invalid document date' using errcode='22023';
    end if;
    v_document := gen_random_uuid();
    v_version := gen_random_uuid();
    insert into public.whatsmedi_health_documents(
      id,account_id,person_id,document_type,title,storage_reference,mime_type,
      document_date,source,source_reference,extraction_status,verification_status,
      recorded_by,recorded_at,created_at,updated_at
    ) values(
      -- Generic Health OS snapshots serialise document rows. Keep the private
      -- object key only in the server-only version table, never this row.
      v_document,p_account,v_person,v_document_type,v_title,null,v_mime,
      case when p_payload ? 'documentDate' and p_payload->>'documentDate' is not null
        then (p_payload->>'documentDate')::date else null end,
      'self_reported','health-vault:'||v_document::text,'not_processed','unverified',
      p_actor,now(),now(),now()
    );
    insert into public.whatsmedi_health_document_versions(
      id,account_id,person_id,document_id,version_number,storage_key,sha256,
      mime_type,byte_size,created_by
    ) values(
      v_version,p_account,v_person,v_document,1,v_storage_key,v_sha256,
      v_mime,v_bytes,p_actor
    );
    v_result := jsonb_build_object(
      'documentId',v_document,'versionId',v_version,
      'scanStatus','pending_scan','replayed',false
    );
  elsif p_operation='attest_scan' then
    if coalesce(p_payload->>'documentId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or coalesce(p_payload->>'versionId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or nullif(trim(p_payload->>'scannerReference'),'') is null
      or length(p_payload->>'scannerReference')>240
      or coalesce(p_payload->>'scannerAuthorityId','') !~ '^[a-z][a-z0-9_-]{2,119}$'
      or p_payload->>'scanStatus' not in ('clean','rejected','failed') then
      raise exception 'Invalid scan attestation' using errcode='22023';
    end if;
    v_document := (p_payload->>'documentId')::uuid;
    v_version := (p_payload->>'versionId')::uuid;
    select scan_status into v_scan_status
    from public.whatsmedi_health_document_versions
    where id=v_version and document_id=v_document and account_id=p_account and person_id=v_person
    for update;
    if v_scan_status is null then
      raise exception 'Document version outside account/person' using errcode='42501';
    end if;
    if v_scan_status <> 'pending_scan' then
      raise exception 'Document version scan already attested' using errcode='55000';
    end if;
    perform 1 from public.whatsmedi_health_vault_scanner_authorities a
      where a.authority_id=p_payload->>'scannerAuthorityId'
        and a.account_id=p_account
        and a.status='active'
        and a.attestor_user_id=p_actor
        and a.approved_by <> p_actor
      for share;
    if not found then
      raise exception 'Independent active scanner authority required' using errcode='42501';
    end if;
    update public.whatsmedi_health_document_versions
    set scan_status=p_payload->>'scanStatus',
      scan_reference=p_payload->>'scannerReference',
      scan_attested_by=p_actor,
      scanned_at=now()
    where id=v_version;
    update public.whatsmedi_health_documents
    set extraction_status=case when p_payload->>'scanStatus'='clean' then 'processing' else 'failed' end,
      updated_at=now()
    where id=v_document and account_id=p_account and person_id=v_person;
    v_result := jsonb_build_object(
      'documentId',v_document,'versionId',v_version,
      'scanStatus',p_payload->>'scanStatus',
      'scannerAuthorityId',p_payload->>'scannerAuthorityId','replayed',false
    );
  elsif p_operation='add_page' then
    if coalesce(p_payload->>'documentId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or coalesce(p_payload->>'versionId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or coalesce(p_payload->>'pageNumber','') !~ '^[1-9][0-9]{0,3}$'
      or (p_payload ? 'pageSha256' and p_payload->>'pageSha256' is not null and p_payload->>'pageSha256' !~ '^[a-f0-9]{64}$') then
      raise exception 'Invalid document page provenance' using errcode='22023';
    end if;
    v_document := (p_payload->>'documentId')::uuid;
    v_version := (p_payload->>'versionId')::uuid;
    v_page := (p_payload->>'pageNumber')::integer;
    if not exists(
      select 1 from public.whatsmedi_health_document_versions
      where id=v_version and document_id=v_document and account_id=p_account
        and person_id=v_person and scan_status='clean'
    ) then
      raise exception 'Clean private document version required' using errcode='42501';
    end if;
    insert into public.whatsmedi_health_document_pages(
      account_id,person_id,document_id,version_id,page_number,page_sha256,created_by
    ) values(
      p_account,v_person,v_document,v_version,v_page,p_payload->>'pageSha256',p_actor
    ) returning id into v_finding;
    v_result := jsonb_build_object(
      'documentId',v_document,'versionId',v_version,'pageId',v_finding,
      'pageNumber',v_page,'replayed',false
    );
  elsif p_operation='record_extraction' then
    if coalesce(p_payload->>'documentId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or coalesce(p_payload->>'versionId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or nullif(trim(p_payload->>'extractorName'),'') is null or length(p_payload->>'extractorName')>120
      or nullif(trim(p_payload->>'extractorVersion'),'') is null or length(p_payload->>'extractorVersion')>120
      or p_payload->>'status' not in ('completed','failed')
      or p_payload->>'subjectMatchStatus' not in ('unassessed','possible_mismatch','matched')
      or coalesce(p_payload->>'pageCount','') !~ '^[1-9][0-9]{0,3}$' then
      raise exception 'Invalid extraction provenance' using errcode='22023';
    end if;
    v_document := (p_payload->>'documentId')::uuid;
    v_version := (p_payload->>'versionId')::uuid;
    v_page_count := (p_payload->>'pageCount')::integer;
    if not exists(
      select 1 from public.whatsmedi_health_document_versions
      where id=v_version and document_id=v_document and account_id=p_account
        and person_id=v_person and scan_status='clean'
    ) then
      raise exception 'Clean private document version required' using errcode='42501';
    end if;
    select count(*) into v_existing_count
    from public.whatsmedi_health_document_pages
    where version_id=v_version and account_id=p_account and person_id=v_person;
    if v_existing_count <> v_page_count then
      raise exception 'Exact document page provenance required' using errcode='22023';
    end if;
    insert into public.whatsmedi_health_document_extractions(
      account_id,person_id,document_id,version_id,extractor_name,extractor_version,
      status,subject_match_status,page_count,created_by
    ) values(
      p_account,v_person,v_document,v_version,p_payload->>'extractorName',
      p_payload->>'extractorVersion',p_payload->>'status',
      p_payload->>'subjectMatchStatus',v_page_count,p_actor
    ) returning id into v_extraction;
    update public.whatsmedi_health_documents
    set extraction_status=p_payload->>'status',updated_at=now()
    where id=v_document and account_id=p_account and person_id=v_person;
    v_result := jsonb_build_object(
      'documentId',v_document,'versionId',v_version,'extractionId',v_extraction,
      'status',p_payload->>'status','subjectMatchStatus',p_payload->>'subjectMatchStatus',
      'replayed',false
    );
  elsif p_operation='record_finding' then
    if coalesce(p_payload->>'documentId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or coalesce(p_payload->>'versionId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or coalesce(p_payload->>'extractionId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or p_payload->>'findingType' not in ('person','date','test_name','value','unit','printed_range','flag','unreadable','ambiguous_field')
      or nullif(trim(p_payload->>'label'),'') is null or length(p_payload->>'label')>240
      or coalesce(p_payload->>'sourcePage','') !~ '^[1-9][0-9]{0,3}$'
      or jsonb_typeof(p_payload->'sourceLocator') <> 'object'
      or p_payload->'sourceLocator' = '{}'::jsonb
      or octet_length((p_payload->'sourceLocator')::text)>2048
      or not (p_payload->'sourceLocator' ? 'kind')
      or jsonb_typeof(p_payload->'sourceLocator'->'kind') <> 'string'
      or nullif(trim(p_payload->'sourceLocator'->>'kind'),'') is null
      or (select count(*) from jsonb_object_keys(p_payload->'sourceLocator'))>16
      or exists(
        select 1
        from jsonb_each(p_payload->'sourceLocator') as locator(key,value)
        where length(key)>64
          or jsonb_typeof(value) not in ('string','number','boolean','null')
          or (jsonb_typeof(value)='string' and length(value#>>'{}')>512)
      )
      or (p_payload ? 'valueNumeric' and p_payload->>'valueNumeric' is not null
        and p_payload->>'valueNumeric' !~ '^-?[0-9]+(\.[0-9]+)?$') then
      raise exception 'Invalid extracted finding provenance' using errcode='22023';
    end if;
    v_document := (p_payload->>'documentId')::uuid;
    v_version := (p_payload->>'versionId')::uuid;
    v_extraction := (p_payload->>'extractionId')::uuid;
    v_page := (p_payload->>'sourcePage')::integer;
    if not exists(
      select 1 from public.whatsmedi_health_document_extractions e
      join public.whatsmedi_health_document_versions v on v.id=e.version_id
      where e.id=v_extraction and e.document_id=v_document and e.version_id=v_version
        and e.account_id=p_account and e.person_id=v_person and e.status='completed'
        and v.scan_status='clean'
    ) or not exists(
      select 1 from public.whatsmedi_health_document_pages
      where version_id=v_version and page_number=v_page
        and account_id=p_account and person_id=v_person
    ) then
      raise exception 'Completed extraction and exact source page required' using errcode='42501';
    end if;
    v_value_numeric := case when p_payload ? 'valueNumeric' and p_payload->>'valueNumeric' is not null
      then (p_payload->>'valueNumeric')::numeric else null end;
    insert into public.whatsmedi_health_document_findings(
      account_id,person_id,document_id,version_id,extraction_id,finding_type,label,
      value_text,value_numeric,unit,printed_range,flag,source_page,source_locator,created_by
    ) values(
      p_account,v_person,v_document,v_version,v_extraction,p_payload->>'findingType',
      p_payload->>'label',p_payload->>'valueText',v_value_numeric,p_payload->>'unit',
      p_payload->>'printedRange',p_payload->>'flag',v_page,p_payload->'sourceLocator',p_actor
    ) returning id into v_finding;
    v_result := jsonb_build_object(
      'documentId',v_document,'versionId',v_version,'extractionId',v_extraction,
      'findingId',v_finding,'replayed',false
    );
  else
    if coalesce(p_payload->>'documentId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or coalesce(p_payload->>'versionId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or coalesce(p_payload->>'extractionId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or coalesce(p_payload->>'findingId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      or nullif(trim(p_payload->>'correctedLabel'),'') is null or length(p_payload->>'correctedLabel')>240
      or nullif(trim(p_payload->>'reason'),'') is null or length(p_payload->>'reason')>1000
      or (p_payload ? 'correctedValueNumeric' and p_payload->>'correctedValueNumeric' is not null
        and p_payload->>'correctedValueNumeric' !~ '^-?[0-9]+(\.[0-9]+)?$') then
      raise exception 'Invalid finding correction provenance' using errcode='22023';
    end if;
    v_document := (p_payload->>'documentId')::uuid;
    v_version := (p_payload->>'versionId')::uuid;
    v_extraction := (p_payload->>'extractionId')::uuid;
    v_finding := (p_payload->>'findingId')::uuid;
    if not exists(
      select 1 from public.whatsmedi_health_document_findings
      where id=v_finding and extraction_id=v_extraction and version_id=v_version
        and document_id=v_document and account_id=p_account and person_id=v_person
    ) then
      raise exception 'Finding outside account/person' using errcode='42501';
    end if;
    v_value_numeric := case when p_payload ? 'correctedValueNumeric' and p_payload->>'correctedValueNumeric' is not null
      then (p_payload->>'correctedValueNumeric')::numeric else null end;
    select c.id into v_previous_correction
    from public.whatsmedi_health_document_corrections c
    where c.finding_id=v_finding and c.account_id=p_account and c.person_id=v_person
      and not exists(
        select 1 from public.whatsmedi_health_document_corrections successor
        where successor.supersedes_correction_id=c.id
      )
    order by c.created_at desc,c.id desc
    limit 1;
    insert into public.whatsmedi_health_document_corrections(
      account_id,person_id,document_id,version_id,extraction_id,finding_id,supersedes_correction_id,
      corrected_label,corrected_value_text,corrected_value_numeric,corrected_unit,
      corrected_printed_range,corrected_flag,correction_reason,corrected_by
    ) values(
      p_account,v_person,v_document,v_version,v_extraction,v_finding,v_previous_correction,
      p_payload->>'correctedLabel',p_payload->>'correctedValueText',v_value_numeric,
      p_payload->>'correctedUnit',p_payload->>'correctedPrintedRange',p_payload->>'correctedFlag',
      p_payload->>'reason',p_actor
    ) returning id into v_correction;
    v_result := jsonb_build_object(
      'documentId',v_document,'versionId',v_version,'extractionId',v_extraction,
      'findingId',v_finding,'correctionId',v_correction,'replayed',false
    );
  end if;

  insert into public.whatsmedi_health_vault_commands(
    account_id,person_id,command_key,actor_id,operation,payload_sha256,result,created_at
  ) values(
    p_account,v_person,p_key,p_actor,'health_vault.'||p_operation,p_payload_sha256,v_result,now()
  );
  insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
  values(
    p_account,p_key,'health_vault.'||p_operation,
    jsonb_build_object(
      'personId',v_person,
      'documentId',v_result->>'documentId',
      'versionId',v_result->>'versionId',
      'extractionId',v_result->>'extractionId',
      'findingId',v_result->>'findingId',
      'correctionId',v_result->>'correctionId',
      'scanStatus',v_result->>'scanStatus',
      'scannerAuthorityId',v_result->>'scannerAuthorityId'
    )
  );
  return v_result;
end $$;

-- Snapshot data intentionally omits private object keys and raw bytes. The
-- UI or model layer can cite only the immutable document/version/page/finding
-- IDs returned here; it cannot equate an omitted finding with a normal value.
create function public.whatsmedi_health_vault_snapshot(
  p_account uuid,
  p_actor uuid,
  p_person uuid
)
returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,pg_temp
as $$
declare
  v_result jsonb;
begin
  perform public.whatsmedi_health_os_guard(p_account,p_actor,p_person,'care_coordination',false);
  v_result := jsonb_build_object(
    'documents',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',d.id,'documentType',d.document_type,'title',d.title,
        'documentDate',d.document_date,'extractionStatus',d.extraction_status,
        'verificationStatus',d.verification_status
      ) order by d.created_at,d.id)
      from public.whatsmedi_health_documents d
      where d.account_id=p_account and d.person_id=p_person
        and d.source_reference like 'health-vault:%'
    ),'[]'::jsonb),
    'versions',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',v.id,'documentId',v.document_id,'versionNumber',v.version_number,
        'sha256',v.sha256,'mimeType',v.mime_type,'byteSize',v.byte_size,
        'scanStatus',v.scan_status,'scannedAt',v.scanned_at
      ) order by v.created_at,v.id)
      from public.whatsmedi_health_document_versions v
      where v.account_id=p_account and v.person_id=p_person
    ),'[]'::jsonb),
    'pages',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',p.id,'documentId',p.document_id,'versionId',p.version_id,
        'pageNumber',p.page_number,'pageSha256',p.page_sha256
      ) order by p.version_id,p.page_number)
      from public.whatsmedi_health_document_pages p
      where p.account_id=p_account and p.person_id=p_person
    ),'[]'::jsonb),
    'extractions',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',e.id,'documentId',e.document_id,'versionId',e.version_id,
        'extractorName',e.extractor_name,'extractorVersion',e.extractor_version,
        'status',e.status,'subjectMatchStatus',e.subject_match_status,
        'pageCount',e.page_count,'createdAt',e.created_at
      ) order by e.created_at,e.id)
      from public.whatsmedi_health_document_extractions e
      where e.account_id=p_account and e.person_id=p_person
    ),'[]'::jsonb),
    'findings',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',f.id,'documentId',f.document_id,'versionId',f.version_id,
        'extractionId',f.extraction_id,'findingType',f.finding_type,
        'label',f.label,'valueText',f.value_text,'valueNumeric',f.value_numeric,
        'unit',f.unit,'printedRange',f.printed_range,'flag',f.flag,
        'sourcePage',f.source_page,'sourceLocator',f.source_locator,
        'superseded',exists(select 1 from public.whatsmedi_health_document_corrections c where c.finding_id=f.id)
      ) order by f.created_at,f.id)
      from public.whatsmedi_health_document_findings f
      where f.account_id=p_account and f.person_id=p_person
    ),'[]'::jsonb),
    'corrections',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',c.id,'findingId',c.finding_id,'correctedLabel',c.corrected_label,
        'correctedValueText',c.corrected_value_text,'correctedValueNumeric',c.corrected_value_numeric,
        'correctedUnit',c.corrected_unit,'correctedPrintedRange',c.corrected_printed_range,
        'correctedFlag',c.corrected_flag,'reason',c.correction_reason,'createdAt',c.created_at
      ) order by c.created_at,c.id)
      from public.whatsmedi_health_document_corrections c
      where c.account_id=p_account and c.person_id=p_person
    ),'[]'::jsonb)
  );
  insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
  values(
    p_account,gen_random_uuid()::text,'health_vault.read',
    jsonb_build_object('personId',p_person)
  );
  return v_result;
end $$;

revoke all on function public.whatsmedi_health_vault_apply(uuid,uuid,text,text,jsonb,text),
  public.whatsmedi_health_vault_snapshot(uuid,uuid,uuid),
  public.whatsmedi_health_vault_version_guard(),
  public.whatsmedi_health_vault_immutable_row()
from public,anon,authenticated;
grant execute on function public.whatsmedi_health_vault_apply(uuid,uuid,text,text,jsonb,text),
  public.whatsmedi_health_vault_snapshot(uuid,uuid,uuid)
to service_role;

comment on table public.whatsmedi_health_document_versions is
  'Immutable private-object provenance. Storage keys are server-only and are never returned by Health Vault snapshots.';
comment on table public.whatsmedi_health_document_findings is
  'Extractor output tied to an immutable document version and exact page/locator. It is not a clinical fact.';
comment on table public.whatsmedi_health_document_corrections is
  'Append-only correction records superseding extractor findings without rewriting original evidence.';

notify pgrst,'reload schema';
commit;
