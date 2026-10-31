-- PROPOSAL ONLY. Requires explicit authorization; not executed.
-- Do not reapply the original migration or change global default privileges.
begin;
revoke execute on function public.whatsmedi_health_os_guard(uuid,uuid,uuid,text,boolean) from service_role;
revoke execute on function public.whatsmedi_health_os_immutable_event() from service_role;
commit;
