
begin;
drop policy if exists wm_bridge_requests_no_direct_client on public.wm_bridge_requests;
create policy wm_bridge_requests_no_direct_client
on public.wm_bridge_requests for all to authenticated
using (false) with check (false);

drop policy if exists wm_bridge_events_no_direct_client on public.wm_bridge_events;
create policy wm_bridge_events_no_direct_client
on public.wm_bridge_events for all to authenticated
using (false) with check (false);

drop policy if exists wm_bridge_upload_grants_no_direct_client on public.wm_bridge_upload_grants;
create policy wm_bridge_upload_grants_no_direct_client
on public.wm_bridge_upload_grants for all to authenticated
using (false) with check (false);

notify pgrst,'reload schema';
commit;

