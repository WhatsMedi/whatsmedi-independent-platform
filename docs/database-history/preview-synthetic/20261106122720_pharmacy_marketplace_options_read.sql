create or replace function public.wm_pharmacy_marketplace_options_read(p_request uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_account uuid;
  v_customer uuid := auth.uid();
begin
  if v_customer is null then raise exception 'authentication_required' using errcode = '42501'; end if;
  select p.account_id into v_account from public.profiles p where p.user_id = v_customer limit 1;
  if v_account is null then raise exception 'seeker_principal_unresolved' using errcode = '42501'; end if;
  if not exists (select 1 from public.wm_bridge_requests r where r.id = p_request and r.account_id = v_account and r.customer_id = v_customer) then
    raise exception 'request_denied' using errcode = '42501';
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object(
    'invitationId', i.id, 'providerId', i.provider_id, 'serviceId', i.service_id, 'state', i.state,
    'availability', i.availability, 'sentAt', i.sent_at, 'respondedAt', i.responded_at, 'expiresAt', i.expires_at,
    'quote', q.quote
  ) order by i.created_at)
  from public.wm_bridge_provider_invitations i
  left join lateral (select jsonb_build_object('reference', q.reference, 'version', q.version, 'currency', q.currency, 'totalMinor', q.total_minor, 'expiresAt', q.expires_at, 'status', q.status) as quote
    from public.wm_bridge_quotes q where q.request_id = i.request_id and q.binding_id = i.binding_id and q.status in ('ISSUED','ACCEPTED') order by q.version desc limit 1) q on true
  where i.request_id = p_request and i.account_id = v_account), '[]'::jsonb);
end $$;
revoke all on function public.wm_pharmacy_marketplace_options_read(uuid) from public, anon;
grant execute on function public.wm_pharmacy_marketplace_options_read(uuid) to authenticated, service_role;


