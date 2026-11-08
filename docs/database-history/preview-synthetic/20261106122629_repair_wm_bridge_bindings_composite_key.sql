alter table public.wm_bridge_bindings add constraint wm_bridge_bindings_id_account_unique unique (id, account_id);
