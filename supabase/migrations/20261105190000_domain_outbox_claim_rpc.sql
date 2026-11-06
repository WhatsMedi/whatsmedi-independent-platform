begin;
create or replace function public.whatsmedi_domain_outbox_claim(p_worker_id text,p_lease_seconds integer default 300,p_event_type text default null)
returns public.whatsmedi_domain_outbox
language plpgsql security definer set search_path=public,pg_catalog
as $$
declare claimed public.whatsmedi_domain_outbox;
begin
  if nullif(trim(p_worker_id),'') is null or p_lease_seconds <= 0 then raise exception 'Invalid worker lease' using errcode='22023'; end if;
  update public.whatsmedi_domain_outbox e set status='PROCESSING',lease_owner=p_worker_id,lease_expires_at=now()+(p_lease_seconds||' seconds')::interval,attempt_count=e.attempt_count+1,updated_at=now()
  where e.id=(select x.id from public.whatsmedi_domain_outbox x where (x.status in ('PENDING','FAILED') or (x.status='PROCESSING' and x.lease_expires_at<now())) and x.available_at<=now() and (p_event_type is null or x.event_type=p_event_type) order by x.created_at for update skip locked limit 1)
  returning e.* into claimed;
  return claimed;
end;
$$;
revoke all on function public.whatsmedi_domain_outbox_claim(text,integer,text) from public,anon,authenticated;
grant execute on function public.whatsmedi_domain_outbox_claim(text,integer,text) to service_role;
commit;
