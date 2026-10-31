-- Metadata-only production preflight. Executed through Supabase's read-only endpoint.
with rows as (
 select 'relation' category,n.nspname||'.'||c.relname identity,
 jsonb_build_object('kind',c.relkind,'rls',c.relrowsecurity,'owner',pg_get_userbyid(c.relowner)) detail
 from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname in ('public','storage','supabase_migrations') and c.relkind in ('r','p','v','m','S')
 union all
 select 'column',n.nspname||'.'||c.relname||'.'||a.attname,
 jsonb_build_object('type',format_type(a.atttypid,a.atttypmod),'notnull',a.attnotnull,'position',a.attnum)
 from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace
 where n.nspname in ('public','storage','supabase_migrations') and a.attnum>0 and not a.attisdropped and c.relkind in ('r','p','v','m')
 union all
 select 'function',n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')',
 jsonb_build_object('return',pg_get_function_result(p.oid),'securityDefiner',p.prosecdef,'config',p.proconfig,'definitionMd5',md5(pg_get_functiondef(p.oid)),'acl',(select jsonb_agg(jsonb_build_object('role',case when x.grantee=0 then 'PUBLIC' else pg_get_userbyid(x.grantee) end,'privilege',x.privilege_type,'grantable',x.is_grantable)) from aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) x))
 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname in ('public','auth') and p.prokind in ('f','p')
 union all
 select 'constraint',n.nspname||'.'||c.relname||'.'||k.conname,jsonb_build_object('definition',pg_get_constraintdef(k.oid,true))
 from pg_constraint k join pg_class c on c.oid=k.conrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='public'
 union all
 select 'policy',schemaname||'.'||tablename||'.'||policyname,jsonb_build_object('permissive',permissive,'roles',roles,'command',cmd,'using',qual,'check',with_check)
 from pg_policies where schemaname in ('public','storage')
 union all
 select 'grant',table_schema||'.'||table_name||'.'||grantee||'.'||privilege_type,jsonb_build_object('grantable',is_grantable)
 from information_schema.role_table_grants where table_schema in ('public','storage')
 union all
 select 'migration',version,jsonb_build_object('name',name,'statementCount',array_length(statements,1)) from supabase_migrations.schema_migrations
 union all
 select 'legacy-child',ns.nspname||'.'||c.relname||'.'||a.attname,jsonb_build_object('parent',p.relname,'rls',c.relrowsecurity)
 from pg_constraint fk join pg_class c on c.oid=fk.conrelid join pg_namespace ns on ns.oid=c.relnamespace join pg_class p on p.oid=fk.confrelid join pg_attribute a on a.attrelid=c.oid and a.attnum=any(fk.conkey)
 where fk.contype='f' and ns.nspname='public' and p.relname in ('contacts','conversations','messages') and c.relname not like 'whatsmedi_%' and c.relname not in ('contacts','conversations','messages') and a.attname in ('contact_id','conversation_id','message_id')
 union all
 select 'bucket',id,jsonb_build_object('public',public,'sizeLimit',file_size_limit,'mimeTypes',allowed_mime_types) from storage.buckets where id='pharmacy-private'
)
select category,identity,detail from rows order by category,identity;
