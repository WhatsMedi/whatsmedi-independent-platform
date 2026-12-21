# WhatsMedi integration handoff

This branch contains source changes only. Application testing, database rollout, worker activation and deployment are pending.

## What is connected

- My Care and My Health use signed-in records. The assistant answers two guided questions using the existing rules. It sends no health data to a third-party model. The report question requires a verified percentage observation linked to the same account and person.
- Family access shares up to 20 request states and timestamps. An account owner with an active personal record can invite another member of the same account for 30 days. The recipient must accept. Access is checked on each read. Owners can revoke shares.
- Accepted and completed appointment cards allow a provider to propose one eligible referral category. Patients can express interest or decline. No records are sent to a new provider. Scheduling, target-provider matching and separate transfer consent remain outside this flow.
- Pharmacy staff independently review the prescription and request in their authorised system before recording review with MFA. They can submit an approved INR quote, record external payment confirmation or cash on delivery, and enter fulfilment and delivery evidence. No payment gateway charges a card.
- A new prescription requires a current grant and a successful private scan. Repeat requests use fresh selections and review.

## Pending private rollout

Review the SQL candidates in this directory against the actual database. They are outside the automatic migrations. The appointment inbox requires the current provider interaction, eligibility and consent contracts. Family access depends on caregiver authority. Referrals depend on provider ownership, category policy, appointment access and active consent. Pharmacy orders depend on the original bridge, qualified pharmacist review, permission checks, quote acceptance, order history and the existing outbox worker. Do not combine the historical synthetic payment procedures with this proposal.

For a private scanner, use an isolated worker with read access to the private quarantine bucket, database service credentials available only to the worker, and an administrator-managed ClamAV installation with current definitions. Configure WHATSMEDI_CLAMSCAN as the absolute path to clamscan. The entry point is node scripts/pharmacy-scan.mjs. A batch checks up to 25 active grants. Schedule within the ten-minute grant window and monitor nonzero exits. The worker checks object size, path and SHA-256 before scanning. Unsupported options, stale definitions, errors and ambiguous results leave the file quarantined. Set an approved retention policy for unused and rejected files before enabling uploads.

Before rollout, verify access separation, expired grants, revoked consent, unavailable scanner handling, quote expiry, duplicate submissions, outbox processing and delivery transitions with synthetic records. Keep external model connections, payments, provider transfers and live patient records disabled until separately configured and approved.
