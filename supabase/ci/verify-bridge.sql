-- Metadata-only assertions, run on the dedicated local source/restore database.
do $$ declare t text; fn record; begin
 if not exists(select 1 from pg_proc where oid='public.wm_bridge_customer_person(uuid,uuid)'::regprocedure and prosecdef)
 then raise exception 'Protected Auth identity resolver must use its restricted definer boundary'; end if;
 foreach t in array array['wm_bridge_bindings','wm_bridge_grants','wm_bridge_documents','wm_bridge_requests','wm_bridge_product_rules','wm_bridge_outbox','wm_bridge_projection','wm_bridge_timeline','wm_bridge_crm_links','wm_bridge_reviews'] loop
  if not (select relrowsecurity from pg_class where oid=('public.'||t)::regclass)
  or has_table_privilege('anon','public.'||t,'SELECT') or has_table_privilege('authenticated','public.'||t,'SELECT')
  then raise exception 'Bridge direct access not denied: %',t; end if;
 end loop;
 for fn in select oid from pg_proc where pronamespace='public'::regnamespace and proname like 'wm_bridge_%' loop
  if has_function_privilege('anon',fn.oid,'EXECUTE') or has_function_privilege('authenticated',fn.oid,'EXECUTE') then raise exception 'Privileged bridge function exposed';end if;
 end loop;
 if not exists(select 1 from storage.buckets where id='whatsmedi-bridge-quarantine' and not public and file_size_limit=6291456) then raise exception 'Private quarantine not configured'; end if;
end $$;
