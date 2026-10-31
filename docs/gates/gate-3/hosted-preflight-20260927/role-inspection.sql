select current_database() as database, current_user as effective_user,
 current_setting('transaction_read_only') as transaction_read_only,
 now() as inspected_at,
 (select jsonb_agg(jsonb_build_object('name',r.rolname,'login',r.rolcanlogin,'superuser',r.rolsuper,'create_role',r.rolcreaterole,'valid_until',r.rolvaliduntil,'config',r.rolconfig))
  from pg_catalog.pg_roles r where r.rolname in ('cli_login_postgres','supabase_read_only_user')) as roles,
 (select jsonb_agg(jsonb_build_object('role',r.rolname,'member',m.rolname,'admin_option',a.admin_option))
  from pg_catalog.pg_auth_members a join pg_catalog.pg_roles r on r.oid=a.roleid join pg_catalog.pg_roles m on m.oid=a.member
  where m.rolname='cli_login_postgres') as login_role_memberships;
