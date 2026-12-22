# Original database activation on 22 December 2026

The original Supabase project received the four batches below. Reconcile migration history by version before any subsequent changes. The file lists describe inputs only. Use the applied database history for the final SQL. Do not replay the candidate files.

The pre-change encrypted archive on D includes public, auth, storage, supabase_migrations, realtime and vault. Authenticated decryption, the original digest and a full pg_restore stream read succeeded. No restore was performed. Recovery requires the original Windows profile and companion DPAPI file. Storage object contents and external credentials require separate recovery.

The catalog now shows 146 public tables, up from 91. All have row-level security enabled. The service role lacks direct SELECT on 27 tables. Preserve those restrictions and check the intended function interfaces before rollout. Neither private storage bucket was opened to the public.

The independent Vercel production configuration contains the public Supabase URL and anonymous key, site URL and disabled early access collection. The service-role credential is deliberately unset. The original encryption key and production Redis URL are unavailable. Do not generate a replacement key for existing encrypted records.

Contact mapping and synchronization, WhatsApp onboarding and queues, AI proposals and release controls remain on hold. Restricted scripts are excluded. Application testing, worker activation and deployment remain pending.

## Applied batches

Each batch used a local lock timeout and scoped access controls. The care batch added a unique index on whatsmedi_appointments(account_id, id). The referral batch uses whatsmedi_providers for provider ownership and security-invoker views.

### 20261222024315 whatsmedi_private_family_and_seeker_access

- 20261105010000_caregiver_authority.sql
- 20261105060000_seeker_person_session_binding.sql
- 20261105070000_seeker_person_provisioning_and_selection.sql
- 20261105243100_seeker_binding_server_read.sql
- family-status-candidate.sql

### 20261222024407 whatsmedi_private_pharmacy_orders_and_checkout

- 20261011044515_whatsmedi_bridge_authority_outbox.sql
- 20261016140219_pharmacy_transaction_actions.sql
- 20261106100000_pharmacy_customer_read_model.sql
- 20261106110000_pharmacy_relationships.sql
- 20261106120000_pharmacy_provider_invitations.sql
- 20261106121000_pharmacy_marketplace_options_read.sql
- pharmacy-orders-candidate.sql
- checkout-candidate.sql

### 20261222024458 whatsmedi_private_care_records_reports_and_vault

- 20261105003000_health_vault_document_provenance.sql
- 20261105071000_health_vault_processing_authority.sql
- 20261105120000_healthmap_canonical_persistence.sql
- 20261105123000_whatsmedi_domain_outbox.sql
- 20261105124000_healthmap_rematch_worker.sql
- 20261105125000_healthmap_gate5_linkage.sql
- 20261105230000_care_completion.sql
- 20261105240000_care_report_ingest.sql
- 20261105241000_health_observation_lineage.sql
- 20261105242000_healthgraph_report_explanation.sql
- 20261105243000_seeker_conversation_runtime.sql
- 20261105243200_seeker_context_server_read.sql

### 20261222024522 whatsmedi_private_referral_consent_and_transfers

- referrals-candidate.sql
- referral-transfer-candidate.sql
