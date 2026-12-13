# WPN preview private storage and permission guard — 2026-12-13

Scope: WhatsMedi Preview Synthetic only. Existing public review site unchanged. No real data, production rollout or regulated services.

Hosted migration: 20261213110649 / wpn_preview_private_storage_permission_guard.

```sql
create policy wpn_private_credentials_deny_client_access on storage.objects
as restrictive for all to anon, authenticated
using (bucket_id <> 'provider-credentials-private')
with check (bucket_id <> 'provider-credentials-private');
revoke execute on function public.whatsmedi_permissions(uuid,uuid) from public,anon,authenticated;
grant execute on function public.whatsmedi_permissions(uuid,uuid) to service_role;
```

## Verified
- Previous health-vault policy was already RESTRICTIVE, not a broad permissive grant. No finding of actual credential object exposure from that policy.
- Added bucket-specific RESTRICTIVE ALL policy, both USING and WITH CHECK, to reject direct client access even if a future permissive policy is added.
- Existing credential bucket private, 5 MiB limit, PDF/PNG/JPEG allowed. Existing unrelated storage policies preserved.
- Both anon and authenticated denied direct invocation of the arbitrary-actor permission projection; service_role execute retained.
- No credential objects visible to either client role. Bucket contains zero objects; this is NOT proof of isolation against a populated bucket, upload/download acceptance, or full Storage API security.
- Existing WPN CI run 49100135980: 36 integration tests passed, 28 offline tests passed, lint/typecheck/build passed; full suite 2240 passed, 2 failed, 11 skipped. Master website boundary fails missing OPTICAL_PRACTICE pack.

## Remaining privileged function review
Catalog inventory found legacy CRM mutators with client EXECUTE grants (broadcast counters, reply slots, duplicate merging, webhook failure counters), intentional trigger functions, authenticated invitation/member management and account-scoped policies. Do not revoke these indiscriminately: identify all runtime callers, nested SQL dependencies and intended authentication boundaries first. Existing CareCircle/CRM and patient projection routines call a service-role operator check; this requires runtime verification, not a pass based on names. No exploit attempts or mutating calls made. Remaining security advisor warnings persist. 

Release remains NO-GO: live authenticated credential upload/readback, private-object negative tests, review separation, full regression, Vercel authorization and signed UP regulatory evidence remain outstanding.
