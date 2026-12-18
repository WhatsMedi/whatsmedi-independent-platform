# Provider Connect — seeker-facing template

The responsive profile template now renders the exact saved draft inside the authenticated, development-only editor. It supports doctor, clinic and hospital configurations without fabricating missing details. The renderer validates the identity and details against the existing allowlists. It intentionally displays no live booking, WhatsApp, QR, visiting card or government verification link.

A real public delivery route requires the approved publication transaction, active verification, revocation, no-store and audited release checks. The current schema prohibits public listing; this commit does not bypass that constraint.

QR implementation requirements: use a pinned, maintained local encoder and independent decoder tests, generate exclusively from the server-validated canonical public URL, retain a four-module quiet zone, test print and scan, and never include private account or patient data. Do not use an external QR generation service. Visiting card export must use the same freshly approved destination. No export may imply an official government KYD identity.

No hosted changes, new dependencies or public routes in this increment.
