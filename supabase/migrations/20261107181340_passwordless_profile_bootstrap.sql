-- Authentication comes from auth.users;
-- name/email metadata never grants provider, clinician or cross-account authority.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_full_name text; v_account_id uuid;
begin
 v_full_name:=left(coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'),''),nullif(trim(new.raw_user_meta_data->>'name'),''),''),120);
 insert into public.accounts(name,owner_user_id)
 values(coalesce(nullif(v_full_name,''),nullif(new.email,''),'My account'),new.id)
 returning id into v_account_id;
 insert into public.profiles(user_id,full_name,email,account_id,account_role)
 values(new.id,v_full_name,coalesce(new.email,''),v_account_id,'owner');
 return new;
end $$;
revoke all on function public.handle_new_user() from public,anon,authenticated;
grant execute on function public.handle_new_user() to service_role;
