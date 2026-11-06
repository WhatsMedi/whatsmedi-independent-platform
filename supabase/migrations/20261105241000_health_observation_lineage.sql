begin;
create table if not exists public.whatsmedi_health_observation_lineage(
  observation_id uuid primary key references public.whatsmedi_health_observations(id) on delete restrict,
  report_id uuid not null references public.whatsmedi_care_reports(id) on delete restrict,
  completion_id uuid not null references public.whatsmedi_care_completions(id) on delete restrict,
  document_id uuid not null references public.whatsmedi_health_documents(id) on delete restrict,
  extraction_id uuid not null references public.whatsmedi_health_document_extractions(id) on delete restrict,
  account_id uuid not null, person_id uuid not null, provider_id uuid not null, service_id uuid not null,
  created_at timestamptz not null default now(), unique(report_id,observation_id)
);
alter table public.whatsmedi_health_observation_lineage enable row level security;
revoke all on public.whatsmedi_health_observation_lineage from public,anon,authenticated,service_role;
grant select on public.whatsmedi_health_observation_lineage to service_role;
create or replace function public.whatsmedi_link_health_observation(
  p_account uuid,p_actor uuid,p_observation uuid,p_report uuid,p_extraction uuid
) returns jsonb language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare o public.whatsmedi_health_observations%rowtype; r public.whatsmedi_care_reports%rowtype; e public.whatsmedi_health_document_extractions%rowtype; l public.whatsmedi_health_observation_lineage%rowtype;
begin
 select * into strict o from public.whatsmedi_health_observations where id=p_observation and account_id=p_account for share;
 select * into strict r from public.whatsmedi_care_reports where id=p_report and account_id=p_account for share;
 select * into strict e from public.whatsmedi_health_document_extractions where id=p_extraction and account_id=p_account for share;
 if o.person_id<>r.person_id or r.document_id<>e.document_id or r.version_id<>e.version_id or r.person_id<>o.person_id then raise exception 'Observation lineage mismatch' using errcode='42501'; end if;
 perform public.whatsmedi_supply_owner(p_account,p_actor,r.provider_id);
 insert into public.whatsmedi_health_observation_lineage(observation_id,report_id,completion_id,document_id,extraction_id,account_id,person_id,provider_id,service_id)
 values(o.id,r.id,r.completion_id,r.document_id,e.id,r.account_id,r.person_id,r.provider_id,r.service_id)
 on conflict(observation_id) do update set report_id=excluded.report_id,completion_id=excluded.completion_id,extraction_id=excluded.extraction_id
 returning * into l;
 return jsonb_build_object('observationId',l.observation_id,'reportId',l.report_id,'completionId',l.completion_id,'extractionId',l.extraction_id);
end $$;
revoke all on function public.whatsmedi_link_health_observation(uuid,uuid,uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.whatsmedi_link_health_observation(uuid,uuid,uuid,uuid,uuid) to service_role;
commit;
