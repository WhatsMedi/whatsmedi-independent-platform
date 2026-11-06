# Authorization and integration evidence

Provider category selection is presentation-only. Privileged operations require
server-side account authorization, organisation membership, verified role,
consent and the relevant workflow contract. The dynamic provider page does not
grant access. `/provider/handoff` accepts only short-lived tokens and relative
WhatsMedi destinations.

Pharmacy prescription, quote, payment, fulfilment and delivery remain gated;
PhlebGo collection assignment and lab handoff remain restricted. No live
external transaction was claimed. WACRM-derived compatibility contracts are
not promoted as independent functionality and remain an explicit migration
blocker.
