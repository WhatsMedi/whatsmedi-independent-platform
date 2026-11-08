# Applied Preview migration history

Read-only source recovery from the authorised Preview Synthetic project's migration metadata. This records previously applied schema definitions; no hosted schema writes occurred. Files here are historical references outside the migration runner. Do not execute them as a batch: many overlap or supersede the canonical source migrations.

Two missing 7 November gate-integrity/outbox-fencing migrations were recovered into the actual migration directory with their original registered names and versions. The clean CI replay must validate them before merge. Other records remain references until equivalence and deployment dependencies are reviewed. Metadata presence is not current schema equivalence or real-user workflow acceptance.
