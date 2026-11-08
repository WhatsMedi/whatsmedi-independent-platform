alter table public.wm_bridge_requests add constraint wm_bridge_requests_id_account_unique unique (id, account_id);
