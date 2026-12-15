# ADR-0001 — Canonical GitHub source owner, folders and source-preservation policy

**Date:** 12 December 2026  
**Status:** ACCEPTED FOR REGISTRY FOUNDATION; SOURCE/ORGANISATION TRANSFER PENDING

## Decision

- Operate and commit using the connected GitHub identity `WhatsMedi` linked to `whatsmedi@gmail.com`.
- Bootstrap `WhatsMedi/whatsmedi` (previously empty) as the **central canonical engineering register**.
- Target `WhatsMediHQ` as the future long-lived organisation only after access and transfer impact approval; transfer is not represented as completed.
- GitHub accounts `dr.smhealth@gmail.com` and `whatsmediadmin@gmail.com` are not used to write during this consolidation because their independent installed repositories are not currently accessible.
- Organise provider system in order: Pharmacy → Diagnostics → Clinical Care; preserve seeker MVP1.
- Maintain **one user experience** with three bounded backend buckets, not a mandatory one-repo runtime.
- Keep `WhatsMediHQ/wacrm` independent as the messaging/CRM engine until securely connected and certified.
- Avoid code duplication, privacy breaches and uncontrolled branch merges.

## What has actually moved

- Central README / folder architecture.
- GitHub and Vercel registries and executable structural validation.
- Controlled historical copy of pure Pharmacy directory display helper, original blob and commit recorded.
- No application runtime, production database, Meta number, WhatsApp conversation, webhook destination, secrets, live pharmacy inventory or external deployment has moved.

## Why no bulk move today?

Bulk source movement without tested branch provenance and database/deployment mapping could sever live webhook receivers, overwrite MFA security, conceal ownership and break controlled seeker MVP1. Organisation transfer itself needs API/permission support not present in the current connected tool set.

## Completion criteria

1. Every source component gets provenance, reviewed destination and owner.
2. Every original repo remains recoverable.
3. All known deployments map to canonical SHA or are explicitly legacy.
4. Integration contracts and tests pass.
5. Organisation permissions, CODEOWNERS and protected production release policy verified.
6. Pharmacy G8 pilot is evidenced separately; registry success does not confer G8.
