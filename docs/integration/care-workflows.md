# WhatsMedi integration handoff

Four batches have reached the original database. See the [activation record](database-activation.md) before reviewing any SQL below. Application testing, worker activation and deployment are pending.

## What is connected

- My Care and My Health use signed-in records. Guided questions stay local. With explicit consent, the configured AI provider classifies a custom question. Only the typed question is sent, which could contain sensitive information. The model cannot query records, write actions or directly compose a clinical answer. The report question requires a verified percentage observation linked to the same account and person.
- Family access shares up to 20 request states and timestamps. An account owner with an active personal record can invite another member of the same account for 30 days. The recipient must accept. Access is checked on each read. Owners can revoke shares.
- Accepted and completed appointment cards allow a provider to propose one eligible referral category. Patients can express interest or decline. After expressing interest, a patient can choose an approved recipient, share the category, reference and date, and withdraw access. The recipient can accept or decline. This does not schedule care or release clinical records.
- Pharmacy staff independently review the prescription and request in their authorised system before recording review with MFA. They can submit an approved INR quote, record external payment confirmation or cash on delivery, and enter fulfilment and delivery evidence. The optional Razorpay checkout is available from order details for an accepted INR quote. It is disabled by default.
- A new prescription requires a current grant and a successful private scan. Repeat requests use fresh selections and review.

## Pending private rollout

Review the SQL candidates in this directory against the actual database. They are outside the automatic migrations. The appointment inbox requires the current provider interaction, eligibility and consent contracts. Family access depends on caregiver authority. Referrals depend on provider ownership, category policy, appointment access and active consent. Pharmacy orders depend on the original bridge, qualified pharmacist review, permission checks, quote acceptance, order history and the existing outbox worker. Do not combine the historical synthetic payment procedures with this proposal.

For a private scanner, use an isolated worker with read access to the private quarantine bucket, database service credentials available only to the worker, and an administrator-managed ClamAV installation with current definitions. Configure WHATSMEDI_CLAMSCAN as the absolute path to clamscan. The entry point is node scripts/pharmacy-scan.mjs. A batch checks up to 25 active grants. Schedule within the ten-minute grant window and monitor nonzero exits. The worker checks object size, path and SHA-256 before scanning. Unsupported options, stale definitions, errors and ambiguous results leave the file quarantined. Set an approved retention policy for unused and rejected files before enabling uploads.

Before rollout, verify access separation, expired grants, revoked consent, unavailable scanner handling, quote expiry, duplicate submissions, outbox processing and delivery transitions with synthetic records. Keep external model connections, payments, provider transfers and live patient records disabled during code review.

## Optional integrations

- For custom questions, WHATSMEDI_QUESTION_AI must be enabled and the tenant must have an enabled provider configuration. The selected provider is shown before consent and rechecked before dispatch. Managed keys use OPENAI_API_KEY, ANTHROPIC_API_KEY or GOOGLE_GENERATIVE_AI_API_KEY. Existing encrypted tenant keys are also supported. Review provider terms and usage limits before enabling private testing.
- Review referrals-candidate.sql before referral-transfer-candidate.sql. The private directory is empty by design. An administrator must approve each participating recipient, service category, label and expiry.
- Review pharmacy-orders-candidate.sql before checkout-candidate.sql. Checkout uses a single pharmacy binding for each merchant configuration. Configure WHATSMEDI_RAZORPAY_BINDING, RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET and a separate RAZORPAY_WEBHOOK_SECRET before setting WHATSMEDI_RAZORPAY to enabled. Use isolated test credentials for the first private rollout. Subscribe to payment.captured at /api/v1/whatsmedi/pharmacy/razorpay-webhook. The order screen can also fetch payment status from the gateway. Browser callback values never mark an order paid.
- A reserved checkout without a bound gateway order can be retried after three minutes. A bound order must reuse the same checkout. Reconcile abandoned gateway orders with the merchant before switching payment method. Refunds and disputes are handled outside this integration. No secrets belong in source control.
