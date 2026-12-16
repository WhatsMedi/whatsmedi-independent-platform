# Hosted migration mapping — 16 December 2026

145 local SQL files versus 125 hosted history records: 16 exact version matches, 68 unique normalized-name candidates, one ambiguous candidate and 60 unmatched. No equivalence assertion. Full row mapping is in hosted-migration-mapping.json. Four December WPN applied SQL statements were recovered verbatim as historical references outside the migration runner. Existing source and production data unchanged. Original comments are preserved even if they describe candidate status before application.

Read-only catalog inspection: all eight inspected public tables (six health-document tables, person authorizations, WPN disclosure drafts) have RLS enabled. Six tables deny direct anon SELECT and authenticated SELECT/INSERT. The health_documents and person_authorizations tables grant these privileges; RLS policy and tenant behavior require separate review. This is not evidence of exposed patient rows. No patient rows queried. No database changes or migration replay.

CI for prior commit 97a14ab was cancelled, not passed. Current source must pass fresh CI before any deployment. Do not promote or retire existing infrastructure.
