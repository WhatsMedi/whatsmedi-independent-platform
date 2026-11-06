-- Forward-only, local-validation Health Vault scanner and extractor authority.
--
-- This migration extends (and intentionally does not rewrite)
-- 20261105003000_health_vault_document_provenance.sql. It records only opaque
-- execution metadata and source coordinates; private object keys, document
-- bytes, OCR text, and vendor credentials never enter these tables or RPCs.
begin;

create table public.whatsmedi_health_vault_extractor_authorities (
  authority_id text primary key check(authority_id ~ '^[a-z][a-z0-9_-]{2,119}$'),
  account_id uuid not null references public.accounts(id),
  executor_user_id uuid not null references auth.users(id),
  status text not null default 'active' check(status in ('active','revoked')),
  approved_by uuid not null references auth.users(id),
  approved_at timestamptz not null default now(),
  revoked_at timestamptz,
  check((status='active' and revoked_at is null) or (status='revoked' and revoked_at is not null)),
  check(executor_user_id <> approved_by)
);

-- One execution exists for each immutable upload version. The browser cannot
-- write it: an approved scanner must progress it one state at a time.
create table public.whatsmedi_health_vault_scan_executions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id),
  person_id uuid not null,
  document_id uuid not null references public.whatsmedi_health_documents(id) on delete restrict,
  version_id uuid not null unique references public.whatsmedi_health_document_versions(id) on delete restrict,
  state text not null check(state in ('UPLOADED','QUARANTINED','SCANNING','SAFE','REJECTED')),
  uploaded_by uuid not null references auth.users(id),
  scanner_authority_id text,
  scanner_actor_id uuid references auth.users(id),
  adapter_name text,
  adapter_version text,
  callback_id text,
  terminal_reason_code text,
  quarantined_at timestamptz,
  scanning_at timestamptz,
  terminal_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key(account_id,person_id)
    references public.whatsmedi_person_accounts(account_id,person_id)
    on delete restrict,
  check(callback_id is null or length(callback_id) between 8 and 160),
  check(terminal_reason_code is null or length(terminal_reason_code) between 1 and 120),
  check(
    (state in ('SAFE','REJECTED') and scanner_authority_id is not null
      and scanner_actor_id is not null and callback_id is not null
      and terminal_reason_code is not null and terminal_at is not null)
    or state not in ('SAFE','REJECTED')
  )
);

create unique index whatsmedi_health_vault_scan_callback_unique
  on public.whatsmedi_health_vault_scan_executions(callback_id)
  where callback_id is not null;
create index whatsmedi_health_vault_scan_executions_owner_idx
  on public.whatsmedi_health_vault_scan_executions(account_id,person_id,document_id,state,created_at);

create table public.whatsmedi_health_vault_scan_events (
  id uuid primary key default gen_random_uuid(),
  scan_execution_id uuid not null references public.whatsmedi_health_vault_scan_executions(id) on delete restrict,
  account_id uuid not null references public.accounts(id),
  person_id uuid not null,
  state text not null check(state in ('UPLOADED','QUARANTINED','SCANNING','SAFE','REJECTED')),
  actor_id uuid references auth.users(id),
  authority_id text,
  correlation_id text not null check(length(correlation_id) between 8 and 200),
  reason_code text,
  created_at timestamptz not null default now(),
  foreign key(account_id,person_id)
    references public.whatsmedi_person_accounts(account_id,person_id)
    on delete restrict
);
create index whatsmedi_health_vault_scan_events_execution_idx
  on public.whatsmedi_health_vault_scan_events(scan_execution_id,created_at,id);

-- An extractor has a separate, independently approved server authority. A
-- scan authority does not implicitly confer permission to read or process a
-- private document after it is SAFE.
create table public.whatsmedi_health_vault_extraction_executions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id),
  person_id uuid not null,
  document_id uuid not null references public.whatsmedi_health_documents(id) on delete restrict,
  version_id uuid not null references public.whatsmedi_health_document_versions(id) on delete restrict,
  scan_execution_id uuid not null references public.whatsmedi_health_vault_scan_executions(id) on delete restrict,
  extractor_authority_id text not null references public.whatsmedi_health_vault_extractor_authorities(authority_id),
  executor_actor_id uuid not null references auth.users(id),
  extractor_name text not null check(extractor_name ~ '^[a-z][a-z0-9_-]{2,119}$'),
  extractor_version text not null check(length(extractor_version) between 1 and 120),
  attempt_number integer not null check(attempt_number between 1 and 1000),
  state text not null check(state in ('PENDING','RUNNING','COMPLETED','FAILED','SUPERSEDED')),
  supersedes_execution_id uuid unique references public.whatsmedi_health_vault_extraction_executions(id) on delete restrict,
  extraction_id uuid references public.whatsmedi_health_document_extractions(id) on delete restrict,
  output_sha256 text check(output_sha256 is null or output_sha256 ~ '^[a-f0-9]{64}$'),
  citation_sha256 text check(citation_sha256 is null or citation_sha256 ~ '^[a-f0-9]{64}$'),
  failure_reason_code text,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key(account_id,person_id)
    references public.whatsmedi_person_accounts(account_id,person_id)
    on delete restrict,
  unique(version_id,extractor_name,extractor_version,attempt_number),
  check(failure_reason_code is null or length(failure_reason_code) between 1 and 120),
  check(
    (state='COMPLETED' and extraction_id is not null and output_sha256 is not null
      and citation_sha256 is not null and completed_at is not null)
    or state <> 'COMPLETED'
  )
);
create unique index whatsmedi_health_vault_extraction_active_unique
  on public.whatsmedi_health_vault_extraction_executions(version_id,extractor_name,extractor_version)
  where state in ('PENDING','RUNNING');
create index whatsmedi_health_vault_extraction_execution_owner_idx
  on public.whatsmedi_health_vault_extraction_executions(account_id,person_id,version_id,state,created_at);

-- A citation is coordinate-only provenance. It must identify an existing page
-- and cannot contain OCR text or other source content.
create table public.whatsmedi_health_vault_extraction_citations (
  id uuid primary key default gen_random_uuid(),
  extraction_execution_id uuid not null references public.whatsmedi_health_vault_extraction_executions(id) on delete restrict,
  account_id uuid not null references public.accounts(id),
  person_id uuid not null,
  document_id uuid not null references public.whatsmedi_health_documents(id) on delete restrict,
  version_id uuid not null references public.whatsmedi_health_document_versions(id) on delete restrict,
  page_number integer not null check(page_number between 1 and 10000),
  source_locator jsonb not null check(jsonb_typeof(source_locator)='object' and source_locator ? 'kind'),
  created_at timestamptz not null default now(),
  foreign key(account_id,person_id)
    references public.whatsmedi_person_accounts(account_id,person_id)
    on delete restrict,
  unique(extraction_execution_id,page_number,source_locator)
);
create index whatsmedi_health_vault_extraction_citations_owner_idx
  on public.whatsmedi_health_vault_extraction_citations(account_id,person_id,version_id,page_number);

-- Dedicated idempotency ledger retains hashes/results only; potentially
-- sensitive vendor payloads and extraction content are never retained here.
create table public.whatsmedi_health_vault_processing_commands (
  account_id uuid not null references public.accounts(id),
  person_id uuid not null,
  command_key text not null check(length(command_key) between 8 and 200),
  actor_id uuid not null references auth.users(id),
  operation text not null check(operation in (
    'scan.quarantine','scan.start','scan.callback',
    'extraction.begin','extraction.start','extraction.complete','extraction.fail','extraction.retry'
  )),
  payload_sha256 text not null check(payload_sha256 ~ '^[a-f0-9]{64}$'),
  result jsonb not null,
  created_at timestamptz not null default now(),
  primary key(account_id,person_id,command_key),
  foreign key(account_id,person_id)
    references public.whatsmedi_person_accounts(account_id,person_id)
    on delete restrict
);

create function public.whatsmedi_health_vault_processing_immutable_row()
returns trigger
language plpgsql
set search_path=pg_catalog,pg_temp
as $$
begin
  raise exception 'Health Vault processing provenance is append-only' using errcode='55000';
end $$;

create function public.whatsmedi_health_vault_scan_execution_guard()
returns trigger
language plpgsql
set search_path=pg_catalog,pg_temp
as $$
begin
  if tg_op='DELETE' then
    raise exception 'Health Vault scan executions are append-only' using errcode='55000';
  end if;
  if old.account_id is distinct from new.account_id
    or old.person_id is distinct from new.person_id
    or old.document_id is distinct from new.document_id
    or old.version_id is distinct from new.version_id
    or old.uploaded_by is distinct from new.uploaded_by
    or old.created_at is distinct from new.created_at then
    raise exception 'Health Vault scan execution identity is immutable' using errcode='55000';
  end if;
  if not (
    (old.state='UPLOADED' and new.state='QUARANTINED')
    or (old.state='QUARANTINED' and new.state='SCANNING')
    or (old.state='SCANNING' and new.state in ('SAFE','REJECTED'))
  ) then
    raise exception 'Invalid Health Vault scan lifecycle transition' using errcode='55000';
  end if;
  new.updated_at:=now();
  return new;
end $$;

create function public.whatsmedi_health_vault_extraction_execution_guard()
returns trigger
language plpgsql
set search_path=pg_catalog,pg_temp
as $$
begin
  if tg_op='DELETE' then
    raise exception 'Health Vault extraction executions are append-only' using errcode='55000';
  end if;
  if old.account_id is distinct from new.account_id
    or old.person_id is distinct from new.person_id
    or old.document_id is distinct from new.document_id
    or old.version_id is distinct from new.version_id
    or old.scan_execution_id is distinct from new.scan_execution_id
    or old.extractor_authority_id is distinct from new.extractor_authority_id
    or old.executor_actor_id is distinct from new.executor_actor_id
    or old.extractor_name is distinct from new.extractor_name
    or old.extractor_version is distinct from new.extractor_version
    or old.attempt_number is distinct from new.attempt_number
    or old.supersedes_execution_id is distinct from new.supersedes_execution_id
    or old.created_at is distinct from new.created_at then
    raise exception 'Health Vault extraction execution identity is immutable' using errcode='55000';
  end if;
  if not (
    (old.state='PENDING' and new.state='RUNNING')
    or (old.state='RUNNING' and new.state in ('COMPLETED','FAILED'))
    or (old.state='FAILED' and new.state='SUPERSEDED')
  ) then
    raise exception 'Invalid Health Vault extraction lifecycle transition' using errcode='55000';
  end if;
  new.updated_at:=now();
  return new;
end $$;

create trigger whatsmedi_health_vault_scan_events_immutable
before update or delete on public.whatsmedi_health_vault_scan_events
for each row execute function public.whatsmedi_health_vault_processing_immutable_row();
create trigger whatsmedi_health_vault_extraction_citations_immutable
before update or delete on public.whatsmedi_health_vault_extraction_citations
for each row execute function public.whatsmedi_health_vault_processing_immutable_row();
create trigger whatsmedi_health_vault_scan_execution_guard
before update or delete on public.whatsmedi_health_vault_scan_executions
for each row execute function public.whatsmedi_health_vault_scan_execution_guard();
create trigger whatsmedi_health_vault_extraction_execution_guard
before update or delete on public.whatsmedi_health_vault_extraction_executions
for each row execute function public.whatsmedi_health_vault_extraction_execution_guard();

-- Each newly registered version enters the durable lifecycle automatically.
-- Existing terminal documents are intentionally not manufactured into new
-- scanner evidence; only pending versions are backfilled as UPLOADED.
create function public.whatsmedi_health_vault_enqueue_scan()
returns trigger
language plpgsql
security definer
set search_path=pg_catalog,pg_temp
as $$
declare
  v_execution uuid;
begin
  insert into public.whatsmedi_health_vault_scan_executions(
    account_id,person_id,document_id,version_id,state,uploaded_by
  ) values(
    new.account_id,new.person_id,new.document_id,new.id,'UPLOADED',new.created_by
  ) on conflict(version_id) do nothing
  returning id into v_execution;
  if v_execution is not null then
    insert into public.whatsmedi_health_vault_scan_events(
      scan_execution_id,account_id,person_id,state,actor_id,authority_id,correlation_id,reason_code
    ) values(
      v_execution,new.account_id,new.person_id,'UPLOADED',new.created_by,null,
      'vault-upload:'||new.id::text,'private_upload_registered'
    );
  end if;
  return new;
end $$;

create trigger whatsmedi_health_vault_enqueue_scan
after insert on public.whatsmedi_health_document_versions
for each row execute function public.whatsmedi_health_vault_enqueue_scan();

insert into public.whatsmedi_health_vault_scan_executions(
  account_id,person_id,document_id,version_id,state,uploaded_by
)
select account_id,person_id,document_id,id,'UPLOADED',created_by
from public.whatsmedi_health_document_versions
where scan_status='pending_scan'
on conflict(version_id) do nothing;

-- One service-role RPC owns every mutable transition. It derives person and
-- document ownership from the immutable version instead of caller payloads.
create function public.whatsmedi_health_vault_processing_apply(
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
  v_scan public.whatsmedi_health_vault_scan_executions%rowtype;
  v_execution public.whatsmedi_health_vault_extraction_executions%rowtype;
  v_prior public.whatsmedi_health_vault_processing_commands%rowtype;
  v_result jsonb;
  v_authority text;
  v_adapter text;
  v_adapter_version text;
  v_callback text;
  v_outcome text;
  v_reason text;
  v_extraction uuid;
  v_output_sha text;
  v_citation_sha text;
  v_citation jsonb;
  v_page integer;
  v_attempt integer;
  v_count integer;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;
  if p_key is null or length(p_key) not between 8 and 200
    or p_operation not in (
      'scan.quarantine','scan.start','scan.callback',
      'extraction.begin','extraction.start','extraction.complete','extraction.fail','extraction.retry'
    )
    or jsonb_typeof(p_payload) <> 'object'
    or p_payload_sha256 is null or p_payload_sha256 !~ '^[a-f0-9]{64}$'
    or coalesce(p_payload->>'documentId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or coalesce(p_payload->>'versionId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'Invalid Health Vault processing command' using errcode='22023';
  end if;
  v_document:=(p_payload->>'documentId')::uuid;
  v_version:=(p_payload->>'versionId')::uuid;
  select person_id into v_person
  from public.whatsmedi_health_document_versions
  where id=v_version and document_id=v_document and account_id=p_account
  for share;
  if v_person is null then
    raise exception 'Document version outside account' using errcode='42501';
  end if;
  perform public.whatsmedi_health_os_guard(p_account,p_actor,v_person,'care_coordination',true);
  perform pg_advisory_xact_lock(hashtextextended(
    'health-vault-processing:'||p_account::text||':'||v_person::text||':'||p_key,0
  ));
  select * into v_prior
  from public.whatsmedi_health_vault_processing_commands
  where account_id=p_account and person_id=v_person and command_key=p_key;
  if found then
    if v_prior.actor_id<>p_actor or v_prior.operation<>p_operation
      or v_prior.payload_sha256<>p_payload_sha256 then
      raise exception 'Health Vault processing idempotency key conflict' using errcode='23505';
    end if;
    return v_prior.result || jsonb_build_object('replayed',true);
  end if;

  select * into v_scan
  from public.whatsmedi_health_vault_scan_executions
  where account_id=p_account and person_id=v_person and document_id=v_document and version_id=v_version
  for update;
  if v_scan.id is null then
    raise exception 'Durable upload lifecycle missing' using errcode='55000';
  end if;
  -- A document that has been withdrawn from evidence review must never become
  -- SAFE later merely because a delayed scanner callback arrives. Deletion is
  -- already prevented by the immutable version foreign keys; this covers the
  -- remaining terminal document states without reinterpreting prior evidence.
  if exists(
    select 1 from public.whatsmedi_health_documents d
    where d.id=v_document and d.account_id=p_account and d.person_id=v_person
      and d.verification_status::text in ('rejected','superseded')
  ) then
    raise exception 'Unavailable Health Vault document cannot be processed' using errcode='42501';
  end if;

  if p_operation like 'scan.%' then
    v_authority:=p_payload->>'scannerAuthorityId';
    if v_authority !~ '^[a-z][a-z0-9_-]{2,119}$' then
      raise exception 'Approved scanner authority required' using errcode='22023';
    end if;
    if not exists(
      select 1 from public.whatsmedi_health_vault_scanner_authorities a
      where a.authority_id=v_authority and a.account_id=p_account and a.status='active'
        and a.attestor_user_id=p_actor and a.approved_by<>p_actor
    ) then
      raise exception 'Active independent scanner authority required' using errcode='42501';
    end if;
    if p_operation='scan.quarantine' then
      v_adapter:=p_payload->>'adapterName';
      v_adapter_version:=p_payload->>'adapterVersion';
      if v_adapter !~ '^[a-z][a-z0-9_-]{2,119}$'
        or nullif(trim(v_adapter_version),'') is null or length(v_adapter_version)>120 then
        raise exception 'Opaque scanner adapter provenance required' using errcode='22023';
      end if;
      if v_scan.state<>'UPLOADED' then
        raise exception 'Uploaded scan lifecycle state required' using errcode='55000';
      end if;
      update public.whatsmedi_health_vault_scan_executions
      set state='QUARANTINED',scanner_authority_id=v_authority,scanner_actor_id=p_actor,
        adapter_name=v_adapter,adapter_version=v_adapter_version,quarantined_at=now()
      where id=v_scan.id;
      insert into public.whatsmedi_health_vault_scan_events(
        scan_execution_id,account_id,person_id,state,actor_id,authority_id,correlation_id,reason_code
      ) values(v_scan.id,p_account,v_person,'QUARANTINED',p_actor,v_authority,p_key,'private_object_quarantined');
      v_result:=jsonb_build_object('scanExecutionId',v_scan.id,'state','QUARANTINED','replayed',false);
    elsif p_operation='scan.start' then
      if v_scan.state<>'QUARANTINED' or v_scan.scanner_authority_id<>v_authority
        or v_scan.scanner_actor_id<>p_actor then
        raise exception 'Quarantined scan authority state required' using errcode='55000';
      end if;
      update public.whatsmedi_health_vault_scan_executions
      set state='SCANNING',scanning_at=now()
      where id=v_scan.id;
      insert into public.whatsmedi_health_vault_scan_events(
        scan_execution_id,account_id,person_id,state,actor_id,authority_id,correlation_id,reason_code
      ) values(v_scan.id,p_account,v_person,'SCANNING',p_actor,v_authority,p_key,'external_scanner_dispatched');
      v_result:=jsonb_build_object('scanExecutionId',v_scan.id,'state','SCANNING','replayed',false);
    else
      if coalesce(p_payload->>'scanExecutionId','')<>v_scan.id::text then
        raise exception 'Scan callback bound to another execution' using errcode='42501';
      end if;
      v_callback:=nullif(trim(p_payload->>'callbackId'),'');
      v_outcome:=p_payload->>'outcome';
      v_reason:=nullif(trim(p_payload->>'reasonCode'),'');
      if v_callback is null or length(v_callback) not between 8 and 160
        or v_outcome not in ('SAFE','REJECTED') or v_reason is null or length(v_reason)>120 then
        raise exception 'Bound terminal scanner callback required' using errcode='22023';
      end if;
      if v_scan.state in ('SAFE','REJECTED') then
        if v_scan.callback_id=v_callback and v_scan.state=v_outcome
          and v_scan.scanner_authority_id=v_authority and v_scan.scanner_actor_id=p_actor then
          v_result:=jsonb_build_object('scanExecutionId',v_scan.id,'state',v_scan.state,'replayed',true);
        else
          raise exception 'Stale or conflicting scan callback denied' using errcode='55000';
        end if;
      else
        if v_scan.state<>'SCANNING' or v_scan.scanner_authority_id<>v_authority
          or v_scan.scanner_actor_id<>p_actor then
          raise exception 'Scanning authority state required' using errcode='55000';
        end if;
        update public.whatsmedi_health_vault_scan_executions
        set state=v_outcome,callback_id=v_callback,terminal_reason_code=v_reason,terminal_at=now()
        where id=v_scan.id;
        update public.whatsmedi_health_document_versions
        set scan_status=case when v_outcome='SAFE' then 'clean' else 'rejected' end,
          scan_reference='vault-scan:'||v_scan.id::text||':'||v_callback,
          scan_attested_by=p_actor,scanned_at=now()
        where id=v_version and scan_status='pending_scan';
        if not found then
          raise exception 'Pending private document version required' using errcode='55000';
        end if;
        update public.whatsmedi_health_documents
        set extraction_status=case when v_outcome='SAFE' then 'processing' else 'failed' end,
          updated_at=now()
        where id=v_document and account_id=p_account and person_id=v_person;
        insert into public.whatsmedi_health_vault_scan_events(
          scan_execution_id,account_id,person_id,state,actor_id,authority_id,correlation_id,reason_code
        ) values(v_scan.id,p_account,v_person,v_outcome,p_actor,v_authority,p_key,v_reason);
        v_result:=jsonb_build_object('scanExecutionId',v_scan.id,'state',v_outcome,'replayed',false);
      end if;
    end if;
  else
    v_authority:=p_payload->>'extractorAuthorityId';
    if v_authority !~ '^[a-z][a-z0-9_-]{2,119}$' then
      raise exception 'Approved extractor authority required' using errcode='22023';
    end if;
    if not exists(
      select 1 from public.whatsmedi_health_vault_extractor_authorities a
      where a.authority_id=v_authority and a.account_id=p_account and a.status='active'
        and a.executor_user_id=p_actor and a.approved_by<>p_actor
    ) then
      raise exception 'Active independent extractor authority required' using errcode='42501';
    end if;
    if v_scan.state<>'SAFE' or not exists(
      select 1 from public.whatsmedi_health_document_versions
      where id=v_version and account_id=p_account and person_id=v_person
        and document_id=v_document and scan_status='clean'
    ) then
      raise exception 'SAFE private document version required for extraction' using errcode='42501';
    end if;
    if p_operation='extraction.begin' then
      v_adapter:=p_payload->>'extractorName';
      v_adapter_version:=p_payload->>'extractorVersion';
      if v_adapter !~ '^[a-z][a-z0-9_-]{2,119}$'
        or nullif(trim(v_adapter_version),'') is null or length(v_adapter_version)>120 then
        raise exception 'Opaque extractor provenance required' using errcode='22023';
      end if;
      if exists(
        select 1 from public.whatsmedi_health_vault_extraction_executions
        where version_id=v_version and extractor_name=v_adapter and extractor_version=v_adapter_version
          and state in ('PENDING','RUNNING')
      ) then
        raise exception 'Active extractor execution already exists' using errcode='23505';
      end if;
      select coalesce(max(attempt_number),0)+1 into v_attempt
      from public.whatsmedi_health_vault_extraction_executions
      where version_id=v_version and extractor_name=v_adapter and extractor_version=v_adapter_version;
      insert into public.whatsmedi_health_vault_extraction_executions(
        account_id,person_id,document_id,version_id,scan_execution_id,
        extractor_authority_id,executor_actor_id,extractor_name,extractor_version,attempt_number,state
      ) values(
        p_account,v_person,v_document,v_version,v_scan.id,
        v_authority,p_actor,v_adapter,v_adapter_version,v_attempt,'PENDING'
      ) returning * into v_execution;
      v_result:=jsonb_build_object('executionId',v_execution.id,'state','PENDING','attemptNumber',v_attempt,'replayed',false);
    elsif p_operation='extraction.start' then
      if coalesce(p_payload->>'executionId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        raise exception 'Extractor execution identifier required' using errcode='22023';
      end if;
      select * into v_execution from public.whatsmedi_health_vault_extraction_executions
      where id=(p_payload->>'executionId')::uuid and account_id=p_account and person_id=v_person
        and document_id=v_document and version_id=v_version
      for update;
      if v_execution.id is null or v_execution.extractor_authority_id<>v_authority
        or v_execution.executor_actor_id<>p_actor or v_execution.state<>'PENDING' then
        raise exception 'Pending extractor execution authority required' using errcode='42501';
      end if;
      update public.whatsmedi_health_vault_extraction_executions
      set state='RUNNING',started_at=now()
      where id=v_execution.id;
      v_result:=jsonb_build_object('executionId',v_execution.id,'state','RUNNING','attemptNumber',v_execution.attempt_number,'replayed',false);
    elsif p_operation='extraction.complete' then
      if coalesce(p_payload->>'executionId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        or coalesce(p_payload->>'extractionId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        or coalesce(p_payload->>'outputSha256','') !~ '^[a-f0-9]{64}$'
        or coalesce(p_payload->>'citationSha256','') !~ '^[a-f0-9]{64}$'
        or jsonb_typeof(p_payload->'citations')<>'array'
        or jsonb_array_length(p_payload->'citations') not between 1 and 10000 then
        raise exception 'Completed extraction provenance and citations required' using errcode='22023';
      end if;
      select * into v_execution from public.whatsmedi_health_vault_extraction_executions
      where id=(p_payload->>'executionId')::uuid and account_id=p_account and person_id=v_person
        and document_id=v_document and version_id=v_version
      for update;
      if v_execution.id is null or v_execution.extractor_authority_id<>v_authority
        or v_execution.executor_actor_id<>p_actor then
        raise exception 'Extractor execution outside server authority' using errcode='42501';
      end if;
      v_extraction:=(p_payload->>'extractionId')::uuid;
      v_output_sha:=p_payload->>'outputSha256';
      v_citation_sha:=p_payload->>'citationSha256';
      if v_execution.state='COMPLETED' then
        if v_execution.extraction_id=v_extraction and v_execution.output_sha256=v_output_sha
          and v_execution.citation_sha256=v_citation_sha then
          v_result:=jsonb_build_object('executionId',v_execution.id,'state','COMPLETED','attemptNumber',v_execution.attempt_number,'replayed',true);
        else
          raise exception 'Stale or conflicting extraction completion denied' using errcode='55000';
        end if;
      else
        if v_execution.state<>'RUNNING' then
          raise exception 'Running extractor execution required' using errcode='55000';
        end if;
        if not exists(
          select 1 from public.whatsmedi_health_document_extractions e
          where e.id=v_extraction and e.account_id=p_account and e.person_id=v_person
            and e.document_id=v_document and e.version_id=v_version and e.status='completed'
        ) then
          raise exception 'Completed immutable extraction provenance required' using errcode='42501';
        end if;
        for v_citation in select value from jsonb_array_elements(p_payload->'citations') loop
          if jsonb_typeof(v_citation)<>'object'
            or coalesce(v_citation->>'pageNumber','') !~ '^[1-9][0-9]{0,3}$'
            or jsonb_typeof(v_citation->'sourceLocator')<>'object'
            or not (v_citation->'sourceLocator' ? 'kind')
            or jsonb_typeof(v_citation->'sourceLocator'->'kind')<>'string'
            or nullif(trim(v_citation->'sourceLocator'->>'kind'),'') is null
            or length(v_citation->'sourceLocator'->>'kind')>64
            or octet_length((v_citation->'sourceLocator')::text)>2048
            or (select count(*) from jsonb_object_keys(v_citation->'sourceLocator'))>9
            or exists(
              select 1 from jsonb_each(v_citation->'sourceLocator') l(key,value)
              where length(key)>64
                or key not in ('kind','start','end','x','y','width','height','rotation','confidence')
                or (key='kind' and jsonb_typeof(value)<>'string')
                or (key<>'kind' and jsonb_typeof(value) not in ('number','boolean','null'))
            ) then
            raise exception 'Coordinate-only source citation required' using errcode='22023';
          end if;
          v_page:=(v_citation->>'pageNumber')::integer;
          if not exists(
            select 1 from public.whatsmedi_health_document_pages
            where account_id=p_account and person_id=v_person and document_id=v_document
              and version_id=v_version and page_number=v_page
          ) then
            raise exception 'Citation must reference an immutable page' using errcode='42501';
          end if;
        end loop;
        update public.whatsmedi_health_vault_extraction_executions
        set state='COMPLETED',extraction_id=v_extraction,output_sha256=v_output_sha,
          citation_sha256=v_citation_sha,completed_at=now()
        where id=v_execution.id;
        for v_citation in select value from jsonb_array_elements(p_payload->'citations') loop
          insert into public.whatsmedi_health_vault_extraction_citations(
            extraction_execution_id,account_id,person_id,document_id,version_id,page_number,source_locator
          ) values(
            v_execution.id,p_account,v_person,v_document,v_version,
            (v_citation->>'pageNumber')::integer,v_citation->'sourceLocator'
          );
        end loop;
        v_result:=jsonb_build_object('executionId',v_execution.id,'state','COMPLETED','attemptNumber',v_execution.attempt_number,'replayed',false);
      end if;
    elsif p_operation='extraction.fail' then
      if coalesce(p_payload->>'executionId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        or nullif(trim(p_payload->>'reasonCode'),'') is null or length(p_payload->>'reasonCode')>120 then
        raise exception 'Running execution and safe failure code required' using errcode='22023';
      end if;
      select * into v_execution from public.whatsmedi_health_vault_extraction_executions
      where id=(p_payload->>'executionId')::uuid and account_id=p_account and person_id=v_person
        and document_id=v_document and version_id=v_version
      for update;
      if v_execution.id is null or v_execution.extractor_authority_id<>v_authority
        or v_execution.executor_actor_id<>p_actor or v_execution.state<>'RUNNING' then
        raise exception 'Running extractor execution authority required' using errcode='42501';
      end if;
      v_reason:=trim(p_payload->>'reasonCode');
      update public.whatsmedi_health_vault_extraction_executions
      set state='FAILED',failure_reason_code=v_reason,completed_at=now()
      where id=v_execution.id;
      v_result:=jsonb_build_object('executionId',v_execution.id,'state','FAILED','attemptNumber',v_execution.attempt_number,'replayed',false);
    else
      if coalesce(p_payload->>'failedExecutionId','') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
        raise exception 'Failed extractor execution identifier required' using errcode='22023';
      end if;
      select * into v_execution from public.whatsmedi_health_vault_extraction_executions
      where id=(p_payload->>'failedExecutionId')::uuid and account_id=p_account and person_id=v_person
        and document_id=v_document and version_id=v_version
      for update;
      if v_execution.id is null or v_execution.extractor_authority_id<>v_authority
        or v_execution.executor_actor_id<>p_actor or v_execution.state<>'FAILED' then
        raise exception 'Failed extractor execution authority required' using errcode='42501';
      end if;
      update public.whatsmedi_health_vault_extraction_executions
      set state='SUPERSEDED'
      where id=v_execution.id;
      insert into public.whatsmedi_health_vault_extraction_executions(
        account_id,person_id,document_id,version_id,scan_execution_id,
        extractor_authority_id,executor_actor_id,extractor_name,extractor_version,attempt_number,
        state,supersedes_execution_id
      ) values(
        p_account,v_person,v_document,v_version,v_scan.id,
        v_authority,p_actor,v_execution.extractor_name,v_execution.extractor_version,
        v_execution.attempt_number+1,'PENDING',v_execution.id
      ) returning * into v_execution;
      v_result:=jsonb_build_object('executionId',v_execution.id,'state','PENDING','attemptNumber',v_execution.attempt_number,'replayed',false);
    end if;
  end if;

  insert into public.whatsmedi_health_vault_processing_commands(
    account_id,person_id,command_key,actor_id,operation,payload_sha256,result
  ) values(p_account,v_person,p_key,p_actor,p_operation,p_payload_sha256,v_result);
  insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
  values(
    p_account,p_key,'health_vault.processing.'||p_operation,
    jsonb_build_object(
      'personId',v_person,'documentId',v_document,'versionId',v_version,
      'scanExecutionId',v_scan.id,'executionId',v_result->>'executionId',
      'state',coalesce(v_result->>'state',v_result->>'scanState'),
      'authorityId',v_authority
    )
  );
  return v_result;
end $$;

-- This readback deliberately omits storage keys, source text, raw model output
-- and vendor credentials. It gives a server-side recovery worker just enough
-- immutable identifiers and execution state to resume safely after restart.
create function public.whatsmedi_health_vault_processing_snapshot(
  p_account uuid,
  p_actor uuid,
  p_document uuid,
  p_version uuid
)
returns jsonb
language plpgsql
security definer
set search_path=pg_catalog,pg_temp
as $$
declare
  v_person uuid;
  v_result jsonb;
begin
  if auth.role() is distinct from 'service_role' then
    raise exception 'Service boundary required' using errcode='42501';
  end if;
  select person_id into v_person
  from public.whatsmedi_health_document_versions
  where id=p_version and document_id=p_document and account_id=p_account;
  if v_person is null then
    raise exception 'Document version outside account' using errcode='42501';
  end if;
  perform public.whatsmedi_health_os_guard(p_account,p_actor,v_person,'care_coordination',false);
  v_result:=jsonb_build_object(
    'scan',(
      select jsonb_build_object(
        'id',s.id,'state',s.state,'adapterName',s.adapter_name,
        'adapterVersion',s.adapter_version,'createdAt',s.created_at,
        'updatedAt',s.updated_at,'terminalAt',s.terminal_at
      ) from public.whatsmedi_health_vault_scan_executions s
      where s.account_id=p_account and s.person_id=v_person
        and s.document_id=p_document and s.version_id=p_version
    ),
    'extractions',coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',e.id,'state',e.state,'extractorName',e.extractor_name,
        'extractorVersion',e.extractor_version,'attemptNumber',e.attempt_number,
        'supersedesExecutionId',e.supersedes_execution_id,'extractionId',e.extraction_id,
        'createdAt',e.created_at,'updatedAt',e.updated_at,'completedAt',e.completed_at
      ) order by e.created_at,e.id)
      from public.whatsmedi_health_vault_extraction_executions e
      where e.account_id=p_account and e.person_id=v_person
        and e.document_id=p_document and e.version_id=p_version
    ),'[]'::jsonb),
    'citations',coalesce((
      select jsonb_agg(jsonb_build_object(
        'executionId',c.extraction_execution_id,'pageNumber',c.page_number,
        'sourceLocator',c.source_locator
      ) order by c.created_at,c.id)
      from public.whatsmedi_health_vault_extraction_citations c
      where c.account_id=p_account and c.person_id=v_person
        and c.document_id=p_document and c.version_id=p_version
    ),'[]'::jsonb)
  );
  insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
  values(
    p_account,gen_random_uuid()::text,'health_vault.processing.read',
    jsonb_build_object('personId',v_person,'documentId',p_document,'versionId',p_version)
  );
  return v_result;
end $$;

alter table public.whatsmedi_health_vault_extractor_authorities enable row level security;
alter table public.whatsmedi_health_vault_scan_executions enable row level security;
alter table public.whatsmedi_health_vault_scan_events enable row level security;
alter table public.whatsmedi_health_vault_extraction_executions enable row level security;
alter table public.whatsmedi_health_vault_extraction_citations enable row level security;
alter table public.whatsmedi_health_vault_processing_commands enable row level security;
revoke all on public.whatsmedi_health_vault_extractor_authorities,
  public.whatsmedi_health_vault_scan_executions,
  public.whatsmedi_health_vault_scan_events,
  public.whatsmedi_health_vault_extraction_executions,
  public.whatsmedi_health_vault_extraction_citations,
  public.whatsmedi_health_vault_processing_commands
from public,anon,authenticated,service_role;
revoke all on function public.whatsmedi_health_vault_processing_immutable_row(),
  public.whatsmedi_health_vault_scan_execution_guard(),
  public.whatsmedi_health_vault_extraction_execution_guard(),
  public.whatsmedi_health_vault_enqueue_scan(),
  public.whatsmedi_health_vault_processing_apply(uuid,uuid,text,text,jsonb,text),
  public.whatsmedi_health_vault_processing_snapshot(uuid,uuid,uuid,uuid)
from public,anon,authenticated;
grant execute on function public.whatsmedi_health_vault_processing_apply(uuid,uuid,text,text,jsonb,text),
  public.whatsmedi_health_vault_processing_snapshot(uuid,uuid,uuid,uuid)
to service_role;

comment on table public.whatsmedi_health_vault_scan_executions is
  'Server-only scanner lifecycle for immutable private document versions. No vendor payload, object key, or document bytes are stored.';
comment on table public.whatsmedi_health_vault_extraction_executions is
  'Server-only extractor lifecycle. A SAFE scan and independently active extractor authority are both required.';
comment on table public.whatsmedi_health_vault_extraction_citations is
  'Coordinate-only source citations bound to immutable private-document pages; not OCR content or a clinical fact.';

notify pgrst,'reload schema';
commit;
