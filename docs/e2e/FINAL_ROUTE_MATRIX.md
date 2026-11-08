# Final route matrix

Deployment: `dpl_8q5VCrE85DCwmeRUrSCbofysh32H`  
SHA: `a98e10dd70e2eeb2dc1e31c216fe30e6b3ba63d0`

| Route | Stakeholder | Auth | Expected | Actual | Status | Evidence |
|---|---|---|---|---|---|---|
| `/` | public | none | homepage | HTML served | PASS | Vercel CLI |
| `/providers` | public | none | provider entry | HTML served | PASS | Vercel CLI |
| `/providers/pharmacies` | public | none | Pharmacy network | HTML served | PASS | Vercel CLI |
| `/api/v1/whatsmedi/pharmacy/orders` | seeker | seeker | API response | `orders_unavailable` JSON | VALID_AUTH_DENIAL | Vercel CLI |
| `/api/v1/me` | seeker | seeker | identity | not exercised with bearer | UNPROVEN | no hosted credentials |
| `/api/v1/health-os` | seeker | seeker | authorized read | not exercised with bearer | UNPROVEN | no hosted credentials |
| `/api/v1/whatsmedi/pharmacy/requests/[requestId]/options` | seeker | seeker | scoped options | not exercised with bearer | UNPROVEN | no hosted credentials |
