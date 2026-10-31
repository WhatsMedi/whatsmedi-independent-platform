# Pharmacy production preparation

No hosted migration, deployment, DNS, credential or production data action is authorised by this build. These remain in the consolidated approval queue.

The existing Dockerfile already declares the public Supabase URL/key as build arguments, validates both before next build and keeps service-role/encryption credentials runtime-only. Prior Gate 7 evidence dated 2026-10-06 records a successful Railway deployment. The historical missing-build-key issue is not assumed to remain active. Current production Pharmacy readiness cannot be certified until the new migrations and code are approved and installed.

Routes: corporate `/whatsmedi`, customer `/pharmacy`, Partner OS `/pharmacy/partner`, Control Tower `/pharmacy/admin`. Host mapping for the four requested domains is implemented in the existing middleware. DNS/certificates require owner-approved deployment configuration. Existing WACRM paths are preserved.

`/api/pharmacy/readiness` probes the new directory function with a slug guaranteed to return no customer/Pharmacy rows. It reports schema availability and local/hosted mode, not blanket production certification. Existing `/api/health` remains the database/Redis dependency check. Both must be monitored externally after deployment.

The protected `/api/pharmacy/jobs` endpoint runs quote expiry/refill/outbox aggregation using an existing authorised principal and an independently configured `PHARMACY_JOB_TOKEN`/`PHARMACY_JOB_ACTOR_ID`. Configure a scheduler only after owner approval. Quote/refill jobs are idempotent. Notifications remain in a durable outbox; no automatic WhatsApp/email/SMS sending is enabled. External delivery transport needs a separately authorised rollout and persisted communication consent. Failures produce correlation IDs and redacted structured events.

Before production: install reviewed migrations in order after schema preflight; provision an explicit Control Tower operations principal; configure private Storage; ensure Redis rate limiting and current secrets; run preview browser/API/security proof; verify current public build arguments in the approved Railway build; verify HTTPS and domain rewrites; enable alerts; rehearse restart and recovery; then request a production rollout. No real clinical data belongs in engineering fixtures.

Backup/restore: include PostgreSQL schema/data and private Storage objects in the same recovery scope. Take a managed encrypted backup before launch, restore to a separate non-production project, verify request/order/receipt/RLS and file hash parity, then run an independent read-back and transaction test. Document retention, key access, backup frequency, RPO/RTO and restore owner. This file is a procedure, not evidence that hosted backup/restore has happened. Never test restoration against production or delete backup objects without explicit owner approval.

Rollback: before commit, failed migrations roll back transactionally. After deploy, disable new Pharmacy routes/RPC permissions or return to the previously approved immutable release; retain Pharmacy records and receipts. A destructive down migration or restore needs separate approval. Do not replay old migrations or reset the dirty working tree.

Control Tower private reads and commands require Supabase authentication assurance `aal2` in hosted mode. Explicit administrator allowlisting does not replace MFA. Before preview certification, the owner must enrol the authorised administrators in MFA and prove sign-in/challenge with those accounts. Engineering does not enrol real credentials or change their security settings. Synthetic local sessions remain confined by the production-disabled fixture guard.
