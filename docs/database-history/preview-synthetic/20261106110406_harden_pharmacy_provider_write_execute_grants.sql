
revoke execute on function public.wm_bridge_review(uuid,uuid,uuid) from public, anon, authenticated;
revoke execute on function public.wm_bridge_provider_quote(uuid,uuid,uuid,text,integer,text,bigint,timestamptz,uuid,text) from public, anon, authenticated;
revoke execute on function public.wm_bridge_confirm_payment(uuid,uuid,uuid,text,text,uuid,text) from public, anon, authenticated;
revoke execute on function public.wm_bridge_provider_fulfilment(uuid,uuid,uuid,text,jsonb,uuid,text) from public, anon, authenticated;
revoke execute on function public.wm_bridge_provider_exception(uuid,uuid,uuid,text,text,boolean,uuid,text) from public, anon, authenticated;
revoke execute on function public.wm_bridge_provider_complete(uuid,uuid,uuid,uuid,text,jsonb) from public, anon, authenticated;

grant execute on function public.wm_bridge_review(uuid,uuid,uuid) to service_role;
grant execute on function public.wm_bridge_provider_quote(uuid,uuid,uuid,text,integer,text,bigint,timestamptz,uuid,text) to service_role;
grant execute on function public.wm_bridge_confirm_payment(uuid,uuid,uuid,text,text,uuid,text) to service_role;
grant execute on function public.wm_bridge_provider_fulfilment(uuid,uuid,uuid,text,jsonb,uuid,text) to service_role;
grant execute on function public.wm_bridge_provider_exception(uuid,uuid,uuid,text,text,boolean,uuid,text) to service_role;
grant execute on function public.wm_bridge_provider_complete(uuid,uuid,uuid,uuid,text,jsonb) to service_role;

