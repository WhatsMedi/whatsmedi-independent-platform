# Consolidated Pharmacy approval queue

Prepared 2026-10-08. Nothing in this queue has been executed. This queue follows the owner's continuous Gate 1–8 command, which explicitly reserves hosted migrations, production configuration/deployment, real transactions and real communications for approval. Local development and synthetic proof continued independently.

## 1. Hosted schema and security certification

**Operation:** read-only target preflight, approved backup, then apply the five Pharmacy migrations in chronological order to an explicitly approved Supabase target. Prefer a separate staging project first. The existing configured production project is `tyaittqixrzufrqbppqb.supabase.co`; its configuration is not approval to modify it.

**Objects:** the fourteen retained Gate 1 domain tables/RPCs; programme applications, file metadata, prescription intakes, events and outbox; private Storage bucket; family authorisation helpers; restrictive shared CRM and administrator MFA guards. Migrations are `20261007170000`, `20261007180000`, `20261007190000`, `20261007200000`, and `20261007210000` with their full names listed in the report and source manifest.

**Destructive:** NO planned drop, reset, data deletion or existing-policy replacement. Restrictive policies intentionally narrow Pharmacy member access. Installation must fail if required existing RLS is disabled or the private bucket conflicts with an existing public bucket.

**Risk:** incompatible hosted schema/dependencies, interrupted application access, incorrect role grants, existing Storage configuration. Review the actual target, migration ledger, legacy foreign keys/policies, Core dependencies and intended role memberships first. Do not replay historical Core migrations.

**Recovery:** transaction rollback before commit; after commit preserve records and receipts, restrict new Pharmacy access and use the prior approved release. A destructive restore/down migration is outside this approval.

**Available proof:** synthetic on-disk PostgreSQL domain, API, RLS, family, replay, security-preflight and independent-process read-back tests. **Required afterwards:** real authenticated JWT/PostgREST checks in both directions, owner/admin `aal1` denial and `aal2` acceptance, private Storage upload/signed-access/expiry/revocation, reviewed onboarding and two approved synthetic staging orders. PGlite is not hosted Supabase certification.

## 2. Hosted identity, configuration and controlled release

**Operation:** configure the approved principals and environment, build an immutable preview, certify it, then separately authorise production promotion and the four domain routes. The build uses the existing Railway/Docker architecture.

**Target/objects:** approved deployment and Supabase Auth; corporate, customer, Partner OS and Control Tower hosts; public build-time Supabase arguments; runtime-only service/encryption secrets; Redis rate limits; private Storage; MFA; readiness/health monitoring. Job token and actor configuration are optional and disabled until approved.

**Destructive:** NO planned operation. **Risk:** incorrect domain routing, owner lockout, credential exposure or unavailable dependencies. The owner enters/enrols real MFA/OTP credentials; engineering does not create real factors or send SMS during local proof.

**Recovery:** promote the prior approved immutable release and disable the new scheduler/routes as required while retaining business data. Do not reset this dirty working tree.

**Pre-proof:** local production build, typecheck, source lint and synthetic suites. **Post-proof:** HTTPS/domain rewrites, cookie/session and OTP/MFA flows, Storage, Redis, health/readiness, redacted logs, alerts, restart and staging browser/API golden loop. Historical Railway success does not certify these new Pharmacy changes.

## 3. Backup and restore rehearsal

**Operation:** approve encrypted database plus private-object backups and restore to a separate non-production target. Define retention, key owner, RPO/RTO and restore owner.

**Objects:** schema, business records, audit/command receipts, Auth relationships and matching private objects. **Destructive:** NO production overwrite; an isolated restore target may be created only as approved. **Risk:** incomplete object/database recovery or exposed restored data. Restrict access and compare hashes, relationships, policies and independent read-back before calling recovery proven. Local process restart proof is available; hosted recovery remains unexecuted.

## 4. Optional models and communications

**Operation:** separately approve any model/data-processor configuration and any notification transport, recipients, message purpose and sending scope. Existing governed tenant AI remains opt-in; manual operations work with AI disabled. Prescription OCR and clinical knowledge retrieval have not been certified or advertised as available extraction/retrieval.

**Objects/target:** approved tenant AI configuration and existing gateway; persisted communication consent; the durable Pharmacy outbox and an approved WhatsApp/email/SMS transport. **Destructive:** NO. **Risk:** external disclosure or unwanted messages. No live model calls or outbound messages occurred in this programme. Recheck consent and role before execution; retain provenance and transport receipts, use retry leases and an emergency disable switch. Do not enable medicine commerce in WhatsApp.

## 5. Real Demo Medicos pilot

**Operation:** authorise named real pharmacy and licensed professionals, consented participants, selected medicines/prescriptions, actual payment/delivery arrangements, dates and human responsibilities.

**Objects:** real customer requests, quotes, pharmacist decisions, orders, invoices, deliveries, refills and operational/economic measurements. **Destructive:** NO planned operation; real healthcare and financial consequences make explicit owner and participant authority necessary.

**Pre-proof:** automated exception scenarios and local browser synthetic orders. **Post-proof:** actual delivery evidence, second freshly reviewed order, measured SLA/repeat metrics and sourced economics. Synthetic UPI references are not payments, dummy licence review is not real verification, and marked delivery states are not real deliveries.

Git commit, push, merge and cleanup are not included. No such action was taken; any later publication of repository changes needs its own explicit instruction.
