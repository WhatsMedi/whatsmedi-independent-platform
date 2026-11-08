
begin;

alter table public.wm_bridge_upload_grants
  add column if not exists person_id uuid,
  add column if not exists purpose text not null default 'pharmacy_prescription_upload',
  add column if not exists storage_prefix text,
  add column if not exists max_bytes integer not null default 6291456,
  add column if not exists allowed_mime_types text[] not null default array['application/pdf','image/png','image/jpeg']::text[];

alter table public.wm_bridge_upload_grants
  drop constraint if exists wm_bridge_upload_grants_person_fk,
  add constraint wm_bridge_upload_grants_person_fk
    foreign key(account_id,person_id)
    references public.whatsmedi_person_accounts(account_id,person_id);

create or replace function public.wm_bridge_issue_prescription_grant(
  p_account uuid,
  p_customer uuid,
  p_person uuid,
  p_binding uuid,
  p_token_hash text,
  p_ttl_seconds integer default 600
) returns jsonb
language plpgsql
security invoker
set search_path=pg_catalog,public,auth,pg_temp
as $$
declare
  b public.wm_bridge_bindings%rowtype;
  gid uuid:=gen_random_uuid();
  expires timestamptz;
  prefix text;
begin
  if p_ttl_seconds < 60 or p_ttl_seconds > 900 then
    raise exception 'invalid_grant_ttl' using errcode='22023';
  end if;
  if length(coalesce(p_token_hash,'')) < 32 then
    raise exception 'invalid_grant_token' using errcode='22023';
  end if;

  perform public.wm_bridge_authorize(p_account,p_customer,p_person,p_binding);

  select * into b
  from public.wm_bridge_bindings
  where id=p_binding and account_id=p_account and customer_id=p_customer
    and person_id=p_person and active;

  if b.id is null then
    raise exception 'binding_denied' using errcode='42501';
  end if;

  expires:=now()+make_interval(secs=>p_ttl_seconds);
  prefix:=p_account::text||'/'||p_person::text||'/'||gid::text||'/';

  insert into public.wm_bridge_upload_grants(
    id,account_id,customer_id,person_id,binding_id,token_hash,
    expires_at,purpose,storage_prefix,max_bytes,allowed_mime_types
  )
  values(
    gid,p_account,p_customer,p_person,p_binding,p_token_hash,
    expires,'pharmacy_prescription_upload',prefix,6291456,
    array['application/pdf','image/png','image/jpeg']::text[]
  );

  return jsonb_build_object(
    'grantId',gid,
    'expiresAt',expires,
    'storagePrefix',prefix,
    'maxBytes',6291456,
    'allowedMimeTypes',array['application/pdf','image/png','image/jpeg']::text[]
  );
end $$;

create or replace function public.wm_bridge_consume_prescription_grant(
  p_grant uuid,
  p_account uuid,
  p_customer uuid,
  p_person uuid,
  p_binding uuid,
  p_token_hash text,
  p_storage_path text,
  p_filename text,
  p_mime text,
  p_bytes integer,
  p_sha256 text
) returns jsonb
language plpgsql
security invoker
set search_path=pg_catalog,public,auth,pg_temp
as $$
declare
  g public.wm_bridge_upload_grants%rowtype;
  doc uuid;
begin
  perform public.wm_bridge_authorize(p_account,p_customer,p_person,p_binding);

  select * into g
  from public.wm_bridge_upload_grants
  where id=p_grant
    and account_id=p_account
    and customer_id=p_customer
    and person_id=p_person
    and binding_id=p_binding
  for update;

  if g.id is null then
    raise exception 'grant_scope_denied' using errcode='42501';
  end if;
  if g.used_at is not null then
    raise exception 'grant_already_used' using errcode='23505';
  end if;
  if g.expires_at <= now() then
    raise exception 'grant_expired' using errcode='42501';
  end if;
  if g.token_hash is distinct from p_token_hash then
    raise exception 'grant_token_denied' using errcode='42501';
  end if;
  if p_storage_path not like g.storage_prefix||'%' then
    raise exception 'storage_scope_denied' using errcode='42501';
  end if;
  if p_mime <> all(g.allowed_mime_types) then
    raise exception 'mime_not_allowed' using errcode='22023';
  end if;
  if p_bytes <= 0 or p_bytes > g.max_bytes then
    raise exception 'file_size_not_allowed' using errcode='22023';
  end if;
  if length(coalesce(p_sha256,'')) <> 64 then
    raise exception 'sha256_required' using errcode='22023';
  end if;
  if nullif(trim(p_filename),'') is null then
    raise exception 'filename_required' using errcode='22023';
  end if;

  insert into public.whatsmedi_pharmacy_documents(
    account_id,upload_session_id,request_id,storage_path,
    original_filename,mime_type,byte_size,sha256
  )
  values(
    p_account,p_grant::text,null,p_storage_path,
    p_filename,p_mime,p_bytes,p_sha256
  )
  returning id into doc;

  update public.wm_bridge_upload_grants
  set used_at=now()
  where id=p_grant;

  return jsonb_build_object(
    'documentId',doc,
    'grantId',p_grant,
    'storagePath',p_storage_path,
    'consumed',true
  );
end $$;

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
  where id=p_request and account_id=p_account
    and customer_id=p_customer and person_id=p_person and binding_id=p_binding
  for update;

  if r.id is null then
    raise exception 'request_scope_denied' using errcode='42501';
  end if;

  select count(*) into invalid_count
  from unnest(coalesce(p_documents,array[]::uuid[])) d(id)
  where not exists(
    select 1
    from public.whatsmedi_pharmacy_documents doc
    where doc.id=d.id
      and doc.account_id=p_account
      and doc.request_id is null
  );

  if invalid_count > 0 then
    raise exception 'document_scope_denied' using errcode='42501';
  end if;

  update public.whatsmedi_pharmacy_documents
  set request_id=p_request::text
  where id=any(coalesce(p_documents,array[]::uuid[]))
    and account_id=p_account
    and request_id is null;

  update public.wm_bridge_requests
  set document_ids=to_jsonb(coalesce(p_documents,array[]::uuid[])),
      updated_at=now()
  where id=p_request;

  return jsonb_build_object(
    'requestId',p_request,
    'documents',coalesce(array_length(p_documents,1),0)
  );
end $$;

revoke all on function public.wm_bridge_issue_prescription_grant(uuid,uuid,uuid,uuid,text,integer),
  public.wm_bridge_consume_prescription_grant(uuid,uuid,uuid,uuid,uuid,text,text,text,text,integer,text),
  public.wm_bridge_attach_documents_to_request(uuid,uuid,uuid,uuid,uuid,uuid[])
from public,anon;

grant execute on function public.wm_bridge_issue_prescription_grant(uuid,uuid,uuid,uuid,text,integer),
  public.wm_bridge_consume_prescription_grant(uuid,uuid,uuid,uuid,uuid,text,text,text,text,integer,text),
  public.wm_bridge_attach_documents_to_request(uuid,uuid,uuid,uuid,uuid,uuid[])
to authenticated,service_role;

notify pgrst,'reload schema';
commit;

