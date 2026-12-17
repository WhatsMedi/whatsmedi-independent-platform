# WhatsMedi Diagnostics OS — Priority 02

**Status: ARCHITECTURAL PLACEHOLDER / WORK NOT AUTHORISED FOR RELEASE.**

Will reuse the exact same seeker entry, identity/consent, verified provider, WhatsMedi One, Value Ledger, audit and QR components built for Pharmacy.

Planned adapter responsibilities (not proof of existence): NABL/accreditation status where applicable, lab and centre verification, test/service discovery, pricing and specimen requirements, home collection requests, sample barcode/chain of custody, lab acceptance, outsourced logistics, report receipt, critical-result handling by qualified humans, exceptions, refunds and ongoing continuity.

**Constraints:** independent labs own test performance and report certification; integrate existing LIS and provider workflow rather than replace it. No invented home-collection appointment, no diagnosis by AI. Limit rollout to approved capacity after Pharmacy + seeker safety gates.

Source candidates: `WhatsMedi/whatsmedi-platform` synthetic diagnostics/Service Assurance branch and reviewed independent-platform provider contracts. Preserve source SHA and test data lineage.
