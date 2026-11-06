# Legacy route compatibility

Canonical provider routes are the fourteen `/providers/:category` paths plus
the historical combined `/providers/dental-optical-specialty-care` compatibility
path. No route redirects to WACRM. Unsupported historical Pharmacy and provider
operations remain unpromoted instead of being redirected to unrelated pages.

Any future redirect must be same-origin, explicit, and covered by the
zero-WACRM regression scanner.
