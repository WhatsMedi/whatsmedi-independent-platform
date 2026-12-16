-- Private credential bucket: explicit deny overrides any future permissive client policy.
create policy wpn_private_credentials_deny_client_access on storage.objects
as restrictive for all to anon, authenticated
using (bucket_id <> 'provider-credentials-private')
with check (bucket_id <> 'provider-credentials-private');
-- Server-only permission projection accepts explicit actor identifiers.
revoke execute on function public.whatsmedi_permissions(uuid,uuid) from public,anon,authenticated;
grant execute on function public.whatsmedi_permissions(uuid,uuid) to service_role;