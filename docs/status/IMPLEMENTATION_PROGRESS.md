# Folio implementation progress

Local candidate on dev · 30 December 2026. The baseline remains in [the audit](PROJECT_STATUS_REPORT.md). This ledger records the current outcome of each [plan task](IMPLEMENTATION_PLAN.md). The counts distinguish local implementation from hosted acceptance.

| Phase | Total | Done | Partial | Pending | Broken | Unknown | Done % |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Phase 1 — Foundations | 4 | 4 | 0 | 0 | 0 | 0 | 100.0% |
| Phase 2 — Identity and administration | 4 | 4 | 0 | 0 | 0 | 0 | 100.0% |
| Phase 3 — Registry and runtime | 5 | 5 | 0 | 0 | 0 | 0 | 100.0% |
| Phase 4 — Dashboard | 4 | 4 | 0 | 0 | 0 | 0 | 100.0% |
| Phase 5 — SDK | 2 | 2 | 0 | 0 | 0 | 0 | 100.0% |
| Final phase — Release and operations | 7 | 4 | 0 | 1 | 1 | 1 | 57.1% |
| Total | 26 | 23 | 0 | 1 | 1 | 1 | 88.5% |

## Evidence by task

The first path for each task identifies an implementation or verification entry point. The plan lists all associated paths. [Release verification](RELEASE_VERIFICATION.md) records the commands and outcomes.

| ID | Deliverable | Status | Evidence | Result or remaining gate |
| --- | --- | --- | --- | --- |
| F01 | Separate build and migration and update the lockfile | ✅ Done | `package.json` · `npm ci && npm run lint && npm run typecheck && npm run build && npm audit && npm audit --omit=dev` | Clean installation reproduces the contract and both audits report zero known findings. |
| F02 | Migrate recorded history and add shared write guards | ✅ Done | `src/prisma/contract.prisma` · `npm run db:migrate && npx prisma db verify --strict && npm run test:recovery` | Fresh and upgraded databases match the contract. Replay preserves history without guessing missing predecessors. |
| F03 | Share caller transactions and paginate audit events | ✅ Done | `src/lib/audit.ts` · `npm run test:integration` | Offset one matches the second event. Negative offsets fail. Failed audit writes undo related mutations. |
| F04 | Split liveness and readiness and attach request IDs | ✅ Done | `src/app/api/live/route.ts` · `npm test && npm run test:recovery` | Missing tables yield 503 while liveness stays 200. The sample secret fails and handled errors expose a request ID. |
| F05 | Enforce write origin, media type, size and rate limits | ✅ Done | `src/lib/auth-limits.ts` · `npm test && npm run test:integration` | Tests cover invalid UTF-8, 413, 415, 403, 429 with retry guidance and recovery after expiry. |
| F06 | Serialize setup and protect login, session and logout | ✅ Done | `src/lib/admin.ts` · `npm run test:integration` | Two simultaneous setups produce one 201 and one 409. Logged-out and expired cookies fail. |
| F07 | Recheck administrator authority under lock | ✅ Done | `src/lib/admin.ts` · `npm run test:integration` | Members cannot mutate users. Two admins attempting mutual removal leave one owner and one effective removal. |
| F08 | Issue and revoke keys transactionally | ✅ Done | `src/lib/api-keys.ts` · `npm run test:integration` | List responses and audit omit secrets. Repeated revocation is safe and future uncached reads fail with 401. |
| F09 | Use environment history for default and explicit rollback | ✅ Done | `src/lib/prompts.ts` · `npm run test:integration && npm run test:recovery` | v3 rolls back to v1 with staging unchanged. Missing history fails safely and explicit targets work. |
| F10 | Serialize version creation and expose a single revision | ✅ Done | `src/lib/prompts.ts` · `npm run test:integration` | Duplicate keys and stale saves return 409, concurrent appends stay sequential and missing messages fail. |
| F11 | Commit deployment pointer, sequence and audit together | ✅ Done | `src/lib/prompts.ts` · `npm run test:integration` | Three independent environments work. An intervening round trip conflicts. A forced audit failure leaves the prior state intact. |
| F12 | Bound comparison work and support pages | ✅ Done | `src/lib/diff.ts` · `npm test && npm run test:integration` | Tests reconstruct originals, handle long and repeated lines, and preserve exact text through the fallback. |
| F13 | Test real HTTP writes and uncached runtime reads | ✅ Done | `tests/registry.mjs` · `npm run test:integration` | Missing deployments yield 404. Correct content is served after promotion and rollback. Revoked credentials yield 401. |
| F14 | Refresh identity and protect administrative controls | ✅ Done | `src/components/auth-page.tsx` · `npm run test:e2e` | New admin can add a member, issue a key once and revoke it. Member sign-in hides key creation. |
| F15 | Preserve drafts and show actual deployment targets | ✅ Done | `src/app/(app)/prompts/page.tsx` · `npm run test:e2e` | Browser opens the new key, retains a conflicting draft, rebases and saves without changing production. One click returns v3 to v1. |
| F16 | Render paged comparisons and attributed changes | ✅ Done | `src/components/comparison.tsx` · `npm run test:e2e` | Retry recovers an interrupted diff. The filtered rollback shows the actor, timestamp and v3 to v1. |
| F17 | Add a self-contained rollback example and responsive shell | ✅ Done | `src/app/page.tsx` · `npm run test:e2e && npm run test:accessibility` | Home example toggles independently. Nine routes pass serious and critical axe checks at two widths. |
| F18 | Validate responses, bound caching and provide invalidation | ✅ Done | `packages/sdk/src/index.ts` · `npm run sdk:build && npm test` | Unit tests cover expiry, disabled cache, eviction, invalidation, timeout, invalid responses and revocation. |
| F19 | Compile and execute a clean tarball consumer | ✅ Done | `tests/registry.mjs` · `npm run test:integration` | Installed client reads the expected versions, invalidates cached content and handles revocation. |
| F20 | Exercise fresh, upgraded and restored PostgreSQL databases | ✅ Done | `tests/verify.mjs` · `npm run test:integration && npm run test:recovery` | Strict verification passes after restore, both pointers survive restart and the negative readiness case is detected. |
| F21 | Test the complete dashboard against real HTTP and PostgreSQL | ✅ Done | `playwright.config.ts` · `npm run test:release && npm run test:e2e && npm run test:accessibility` | Both suites pass independently and in the combined run with retries disabled. |
| F22 | Gate SDK publication on the tested main SHA | ✅ Done | `scripts/check-deploy.mjs` · `npm test && node scripts/check-release.mjs && actionlint` | Workflow lint passes. Policy tests reject off-branch and mismatched releases. No publication occurs locally. |
| F23 | Document setup, API, caching, backup and promotion | ✅ Done | `README.md` · `npm run db:migrate && npx prisma db verify --strict && npm run test:release` | Check links and match the runbook to the clean install, schema, package and browser checks. |
| F24 | Restore hosting and verify an approved main deployment | 🛑 Broken | `vercel.json` · `curl -fsS "$FOLIO_URL/api/health" && curl -fsS "$FOLIO_URL/api/live"` | GET /, /login, /prompts, /api/health and /api/live returned HTTP 402 DEPLOYMENT_DISABLED. |
| F25 | Time an authorized fresh provider installation | ❓ Unknown | `README.md` · `curl -fsS "$FOLIO_URL/api/health"` | The button exists. No fresh hosted installation was timed. |
| F26 | Promote the verified SDK and check the published artifact | ⏳ Pending | `packages/sdk/package.json` · `npm view @rejisterjack/folio@0.2.0 version` | npm view returned 0.1.0. The new 0.2.0 package is local. |

## Remaining decisions

- F24 remains blocked by disabled hosting. Check hosting access, release SHA and health before rollout.
- F25 requires a timed fresh installation against Vercel and Neon. Local PostgreSQL does not establish hosted provisioning speed.
- F26 requires authorized publication and an installation from npm. The locally packed 0.2.0 client passed. npm reported 0.1.0.

## Latest release evidence

[Production readiness](PRODUCTION_READINESS.md) · [Feature matrix](FEATURE_TEST_MATRIX.md) · [Release checklist](RELEASE_CHECKLIST.md)
