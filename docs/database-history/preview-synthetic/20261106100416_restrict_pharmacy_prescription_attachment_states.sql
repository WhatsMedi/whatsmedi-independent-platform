
begin;

create or replace function public.wm_bridge_attach_documents_to_request(
  p_account uuid,
  p_customer uuid,
  p_person uuid,
  p_binding uuid,
  p_request uuid,
  p_documents uuid[]
) returns jsonb
language plpgsql
security invoker
set search_path=pg_catalog,public,auth,pg_temp
as $$
declare
  r public.wm_bridge_requests%rowtype;
  invalid_count integer;
begin
  perform public.wm_bridge_authorize(p_account,p_customer,p_person,p_binding);

  select * into r
  from public.wm_bridge_requests
  where id=p_request
    and account_id=p_account
    and customer_id=p_customer
    and person_id=p_person
    and binding_id=p_binding
  for update;

  if r.id is null then
    raise exception 'request_scope_denied' using errcode='42501';
  end if;

  if r.state not in ('REQUESTED','REVIEWED') then
    raise exception 'prescription_attachment_not_allowed' using errcode='42501';
  end if;

  select count(*) into invalid_count
  from unnest(coalesce(p_documents,array[]::uuid[])) d(id)
  where not exists(
    select 1
    from public.whatsmedi_pharmacy_documents doc
    join public.wm_bridge_upload_grants g
      on g.id::text=doc.upload_session_id
    where doc.id=d.id
      and doc.account_id=p_account
      and doc.request_id is null
      and g.account_id=p_account
      and g.customer_id=p_customer
      and g.person_id=p_person
      and g.binding_id=p_binding
      and g.used_at is not null
  );

  if invalid_count > 0 then
    raise exception 'document_scope_denied' using errcode='42501';
  end if;

  update public.whatsmedi_pharmacy_documents doc
  set request_id=p_request::text
  from public.wm_bridge_upload_grants g
  where doc.id=any(coalesce(p_documents,array[]::uuid[]))
    and doc.account_id=p_account
    and doc.request_id is null
    and g.id::text=doc.upload_session_id
    and g.account_id=p_account
    and g.customer_id=p_customer
    and g.person_id=p_person
    and g.binding_id=p_binding
    and g.used_at is not null;

  update public.wm_bridge_requests
  set document_ids=to_jsonb(coalesce(p_documents,array[]::uuid[])),
      updated_at=now()
  where id=p_request;

  return jsonb_build_object(
    'requestId',p_request,
    'documents',coalesce(array_length(p_documents,1),0)
  );
end $$;

revoke all on function public.wm_bridge_attach_documents_to_request(uuid,uuid,uuid,uuid,uuid,uuid[])
from public,anon;
grant execute on function public.wm_bridge_attach_documents_to_request(uuid,uuid,uuid,uuid,uuid,uuid[])
to authenticated,service_role;

notify pgrst,'reload schema';
commit;

