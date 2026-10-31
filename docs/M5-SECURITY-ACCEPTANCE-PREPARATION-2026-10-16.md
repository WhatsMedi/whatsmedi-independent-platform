# M5 Security Acceptance Preparation — 16 October 2026

## Decision

**NO-GO.** This preparation did not start Docker, M5, Supabase, a database, or a browser-authentication flow. It did not contact hosted Supabase or change the protected M5 configuration, firewall, volumes, migrations, website, or original WACRM.

The current M5 environment cannot be used for authenticated Task 20 or Website → WACRM → Supabase → Health Orbit acceptance until an independent reviewer accepts evidence from a controlled run.

## Preserved evidence examined

| Protected input | SHA-256 | Static finding |
| --- | --- | --- |
| `C:\Users\pc\WhatsMedi\wacrm\supabase\config.toml` | `F8778287ACCCA0118F1EDD9B7F9B43E4942BC3CC119AF7FAD2ABCA3542A9CC42` | M5 requests API `54321` and database `54322`; Studio, local SMTP, analytics, and Edge Runtime are disabled. |
| `C:\Users\pc\WhatsMedi\wacrm\Start-WhatsMedi-M5-Local.ps1` | `C1E589C1D908E0CA88DAD55C94A816FBD987394C605D53BF80A887A0E5A6253F` | Requires the named scoped firewall rule, an elevated token, Docker availability, and `whatsmedi-m5-loopback`; it uses Supabase CLI `2.121.0`. |
| `C:\Users\pc\WhatsMedi\wacrm\scripts\m5\Test-M5NetworkAcceptance.ps1` | `7AA507C89E29806B57E230B544E2D66C6864BEC491D8D5CDACEFDFF18D5A7489` | Enumerates Docker `HostConfig.PortBindings`, permits only `54321`, `54322`, and `54324`, checks loopback API/Auth/Storage and container-local PostgreSQL, then performs a same-host IPv4 probe. |
| `C:\Users\pc\WhatsMedi\wacrm\scripts\m5\Invoke-M5RemoteConnectivityProbe.ps1` | `4B5BD14E14DA631A6B58DFF43EA0703DF1D9C151F3FA035822EE3EFD0F3537F8` | A bounded remote TCP-only probe source exists. It checksum-binds an approved publication manifest, rejects loopback targets/unapproved ports, writes redacted evidence, and returns non-zero for reachable, timed-out, or inconclusive results. |

The candidate's own `supabase/config.toml` uses separate `64321`/`64322` ports. It is an isolated candidate configuration, not the preserved M5 configuration or evidence that M5 is safe to start.

## Concrete M5 blockers

1. **Host exposure failed.** The recorded controlled M5 run published API and database on `0.0.0.0` and `[::]`; same-host connections to a non-loopback address succeeded. Docker bridge option `host_binding_ipv4=127.0.0.1` did not override those explicit published bindings.
2. **No accepted independent-device evidence.** The remote-probe implementation exists, but no separately authorised physical LAN device/operator has executed it against the complete actual port inventory. A host probing its own LAN address is not independent evidence.
3. **IPv6 is not accepted.** The local acceptance script probes IPv4 only. The remote probe deliberately reports IPv6 as inconclusive unless approved non-loopback IPv6 targets are included and tested.
4. **Firewall-only is not an equivalent strict-binding control.** A scoped firewall rule exists, but it is not a substitute for loopback-only Docker binding without explicit owner risk acceptance and independent verification of IPv4 and IPv6 denial.
5. **No independent security sign-off.** The source can produce redacted evidence but cannot attest to the network position of the test device or approve the environment.
6. **Auth, Storage, and browser persistence remain unverified.** They require a healthy, accepted local stack and normal synthetic-provider authentication; no cookie, fixture, or client-supplied identity may substitute for that step.

## Static control assessment

| Control | Result | Limitation |
| --- | --- | --- |
| Local component scope | Prepared | API/Auth/Storage are expected behind API `54321`; PostgreSQL is `54322`; disabled services must remain disabled. Runtime inspection is still required. |
| Port inventory | Prepared | The local test rejects host ports outside `54321`, `54322`, `54324`, but must inspect actual Docker bindings after start. |
| Secret handling | Prepared | The launcher redacts credential-like output. The future run must use local-only environment values and retain no tokens, connection strings, or user records in evidence. |
| Database and volume protection | Prepared | No migration, reset, seed, volume removal, or prune is authorised. The preserved volume state is treated as disposable-but-protected until a separately approved recovery plan exists. |
| Network denial | Not accepted | Existing same-host IPv4 evidence is insufficient; independent device IPv4/IPv6 results are required. |
| Reviewer independence | Not accepted | A reviewer separate from the operator must verify the manifest hash, device/network position, raw redacted artifacts, results, and shutdown. |

Supabase documents `api.port` and `db.port` as local-service port settings, not a host-interface binding control. Its current configuration reference has no documented `host_ip`/bind-address setting for those keys. Therefore `config.toml` port values alone cannot be presented as proof of loopback-only Docker publication. [Supabase CLI config](https://supabase.com/docs/guides/local-development/cli/config)

## Exact acceptance evidence required

An independently authorised reviewer must receive and approve all of the following, with SHA-256 values recorded:

1. Frozen source hashes above plus the exact approved firewall-rule identifier and effective address/port filters.
2. The pre-approved publication manifest containing target identity, non-loopback IPv4, every actual published port, applicable non-loopback IPv6 addresses, and an approval reference.
3. Post-start Docker inspection limited to the `wacrm` Supabase project: container labels, full `HostConfig.PortBindings`, and no unexpected published port. Any `0.0.0.0` or `[::]` binding fails the strict-binding criterion.
4. Loopback-only health evidence: API `/health`, Auth health, Storage health, and PostgreSQL readiness, with only redacted diagnostics.
5. A separately operated physical LAN-device run of `Invoke-M5RemoteConnectivityProbe.ps1`, checksum-bound to the manifest, covering every published target port over IPv4 and applicable IPv6.
6. Operator attestation that the probe device was distinct from the target host and on the authorised network; an `INCONCLUSIVE`, timeout, or reachable result is a failure/no-go, not a pass.
7. Shutdown evidence that only M5 was stopped and no listener remains on the published M5 ports; preserved volume identifiers and migration files must be unchanged.

## Separately approvable execution scope

This is the smallest next infrastructure approval; it is not granted by this document:

1. Name the independent physical LAN device, its operator, and the independent security reviewer.
2. Approve the exact, hash-pinned launcher, local test, remote-probe source, and publication manifest.
3. Permit one UAC-elevated start of the existing M5 project only. No migrations, resets, seeds, hosted targets, user provisioning, browser use, or app changes during the network gate.
4. Inspect every actual host binding before application use. If a binding is all-interface, unexpected, or unverifiable, stop only M5 and retain redacted evidence.
5. Run loopback health checks and the independent remote probe. Any failed/inconclusive IPv4 or applicable IPv6 check stops M5.
6. Require the independent reviewer to record an acceptance or rejection. Only an explicit acceptance permits the next, separately approved synthetic-authentication demonstration.

## Post-acceptance demonstration boundary

After network acceptance, a separate run may configure the isolated candidate only with independently checked local values, create a disposable synthetic provider through normal Auth, establish an ordinary session, and invoke the existing non-production Task 20 flag. The evidence must show Website → WACRM → authenticated provider session → local Supabase persistence → authorised Health Orbit read-back. It must not use hosted Supabase, a forged cookie, real users, real health data, Meta messaging, payment, or regulated commerce.

## Rollback

There is no runtime change to roll back. Remove this documentation-only preparation record if rejected. If a later approved controlled run fails, stop only the `wacrm` M5 project, retain redacted logs and checksums outside the repository, and do not alter volumes, migrations, firewall rules, the original WACRM, or the Master Website.

## Validation performed

* Static source inspection of the four hash-pinned protected inputs above: completed without executing their Docker, network, firewall, database, or startup paths.
* `npm run typecheck` in the isolated candidate: exit `0`; no TypeScript diagnostics.
* `npm test`: **not counted**. Two attempts reached the Vitest banner but produced no summary or exit status in this execution channel. Their stdout/stderr were retained outside the repository under the Codex working directory. No process was terminated without verified ownership. This is a test-runner evidence limitation, not a passing regression result and not M5 evidence.
