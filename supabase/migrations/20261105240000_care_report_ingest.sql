-- Local/non-production proposal: completion-linked report provenance.
begin;
create table if not exists public.whatsmedi_care_reports(
  id uuid primary key default gen_random_uuid(), account_id uuid not null,
  completion_id uuid not null references public.whatsmedi_care_completions(id),
  document_id uuid not null references public.whatsmedi_health_documents(id),
  version_id uuid not null references public.whatsmedi_health_document_versions(id),
  person_id uuid not null, provider_id uuid not null, service_id uuid not null,
  source text not null default 'provider_upload', status text not null default 'received',
  idempotency_key text not null, artifact_sha256 text not null,
  created_at timestamptz not null default now(),
  unique(account_id,idempotency_key), unique(completion_id)
);
alter table public.whatsmedi_care_reports enable row level security;
revoke all on public.whatsmedi_care_reports from public,anon,authenticated,service_role;
grant select on public.whatsmedi_care_reports to service_role;

create or replace function public.whatsmedi_care_report_ingest(
  p_account uuid, p_actor uuid, p_completion uuid, p_idempotency_key text,
  p_document_id uuid, p_version_id uuid, p_artifact_sha256 text
) returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare c public.whatsmedi_care_completions%rowtype; r public.whatsmedi_care_reports%rowtype;
begin
  if p_idempotency_key is null or length(p_idempotency_key) < 8 or p_artifact_sha256 !~ '^[a-f0-9]{64}$' then
    raise exception 'Invalid report ingest command' using errcode='22023';
  end if;
  select * into strict c from public.whatsmedi_care_completions where id=p_completion and account_id=p_account for update;
  if c.completion_status <> 'completed' then raise exception 'Completed care required' using errcode='42501'; end if;
  perform public.whatsmedi_supply_owner(p_account,p_actor,c.provider_id);
  if not exists(select 1 from public.whatsmedi_health_documents d where d.id=p_document_id and d.account_id=p_account and d.person_id=c.person_id)
     or not exists(select 1 from public.whatsmedi_health_document_versions v where v.id=p_version_id and v.document_id=p_document_id and v.account_id=p_account and v.person_id=c.person_id) then
    raise exception 'Report document outside completion lineage' using errcode='42501';
  end if;
  insert into public.whatsmedi_care_reports(account_id,completion_id,document_id,version_id,person_id,provider_id,service_id,idempotency_key,artifact_sha256)
  values(p_account,c.id,p_document_id,p_version_id,c.person_id,c.provider_id,c.service_id,p_idempotency_key,p_artifact_sha256)
  on conflict(account_id,idempotency_key) do update set artifact_sha256=excluded.artifact_sha256
  returning * into r;
  return jsonb_build_object('reportId',r.id,'completionId',r.completion_id,'documentId',r.document_id,'versionId',r.version_id,'replayed',r.created_at < now());
end $$;
revoke all on function public.whatsmedi_care_report_ingest(uuid,uuid,uuid,text,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.whatsmedi_care_report_ingest(uuid,uuid,uuid,text,uuid,uuid,text) to service_role;
commit;
