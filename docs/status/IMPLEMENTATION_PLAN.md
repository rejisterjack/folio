# Folio implementation plan

## Summary

26 ordered tasks. Sizes are relative engineering estimates. S covers a focused change, M spans connected files, L spans persistence, concurrency or multiple service boundaries.

**By phase** — Phase 1 — Foundations 4, Phase 2 — Identity and administration 4, Phase 3 — Registry and runtime 5, Phase 4 — Dashboard 4, Phase 5 — SDK 2, Final phase — Release and operations 7

**By app or owner** — Workspace 1, Database 1, API 11, Dashboard 4, SDK 2, QA 2, CI 1, Docs 1, Hosting 2, Release 1

**By size** — M 16, L 9, S 1

See [importable tasks](implementation-plan.json) and [current outcomes](IMPLEMENTATION_PROGRESS.md). File actions are relative to the audited baseline. The app, API and database share a workspace. QA owns cross-package fixtures. Hosting and Release rows identify configuration to check and evidence to update.

### Common acceptance checklist

Run the full regression gates after the harness is in place. Task-specific tests below are acceptance checks for the integrated build. Test command availability does not impose extra implementation dependencies.

- [ ] Run `npm ci`, `npm audit` and `npm audit --omit=dev`.
- [ ] Run `npm run lint`, `npm run typecheck` and `npm test`.
- [ ] Run `npm run sdk:build`, `npm run build` and `npm run test:release` with the [isolated fixture](../OPERATIONS.md#repeatable-release-checks).
- [ ] Verify migrations, contract reproducibility and workflow syntax. Verify public operations only during approved promotion.

## Phase 1 — Foundations

Make database changes explicit, keep regenerated contracts reproducible and expose useful service probes.

### F01 · Build and dependency hygiene

**Workspace · infra · M** — Separate build and migration and update the lockfile. Depends on None.

Build runs migrations implicitly. The existing test command runs two files.

Split the build script, pin compatible framework and transitive fixes, then include test type checks.

- Modify `package.json`, `package-lock.json`, `tsconfig.json`, `.gitignore`.
- Create `tsconfig.tests.json`.
- [ ] Clean installation reproduces the contract and both audits report zero known findings.
- [ ] Pass `npm ci && npm run lint && npm run typecheck && npm run build && npm audit && npm audit --omit=dev`.

### F02 · Recoverable deployment history and write locks

**Database · infra · L** — Migrate recorded history and add shared write guards. Depends on F01.

A current pointer alone cannot identify the previous deployment. No shared empty-registry lock.

Model sequenced transitions, rate windows and the admin mutex. Emit artifacts, seed the lock and import recorded before/after transitions.

- Modify `src/prisma/contract.prisma`, `src/prisma/contract.json`, `src/prisma/contract.d.ts`.
- Create `migrations/app/20261230T0446_deployment_history_and_write_guards/migration.ts`, `migrations/app/20261230T0446_deployment_history_and_write_guards/migration.json`, `migrations/app/20261230T0446_deployment_history_and_write_guards/ops.json`, `migrations/snapshots/4a7575f4caf004fd547ab014c7ad6a8960b98f4eebf6c9d41096d4a15c9212b5/contract.json`, `migrations/snapshots/4a7575f4caf004fd547ab014c7ad6a8960b98f4eebf6c9d41096d4a15c9212b5/contract.d.ts`.
- [ ] Fresh and upgraded databases match the contract. Replay preserves history without guessing missing predecessors.
- [ ] Pass `npm run db:migrate && npx prisma db verify --strict && npm run test:recovery`.

### F03 · Atomic audit writes and paging

**API · fix · M** — Share caller transactions and paginate audit events. Depends on F02.

Writes use the global client. The list stops at a fixed limit.

Pass the transaction into event creation. Sort by timestamp and ID, validate offsets and keep prompt filtering.

- Modify `src/lib/audit.ts`, `src/app/api/audit/route.ts`.
- [ ] Offset one matches the second event. Negative offsets fail. Failed audit writes undo related mutations.
- [ ] Pass `npm run test:integration`.

### F04 · Service health and redacted diagnostics

**API · infra · M** — Split liveness and readiness and attach request IDs. Depends on F02.

A basic query cannot detect a missing schema. Raw internal errors reach logs.

Validate the secret and migration boundary under a deadline. Emit minimal structured logs and browser protections.

- Modify `src/app/api/health/route.ts`, `src/lib/http.ts`, `src/lib/secrets.ts`, `.env.example`, `next.config.ts`.
- Create `src/app/api/live/route.ts`.
- [ ] Missing tables yield 503 while liveness stays 200. The sample secret fails and handled errors expose a request ID.
- [ ] Pass `npm test && npm run test:recovery`.

## Phase 2 — Identity and administration

Keep the registry under its owner’s control and protect both browser sessions and runtime credentials.

### F05 · Write validation and abuse controls

**API · fix · M** — Enforce write origin, media type, size and rate limits. Depends on F02, F04.

Unbounded JSON and missing shared login and user write limits.

Reject foreign origins and invalid input. Enforce per-minute limits using expiring PostgreSQL counters.

- Modify `src/lib/actors.ts`, `src/lib/http.ts`, `src/lib/validate.ts`.
- Create `src/lib/auth-limits.ts`, `src/lib/identity.test.ts`.
- [ ] Tests cover invalid UTF-8, 413, 415, 403, 429 with retry guidance and recovery after expiry.
- [ ] Pass `npm test && npm run test:integration`.

### F06 · First owner and session lifecycle

**API · fix · L** — Serialize setup and protect login, session and logout. Depends on F03, F05.

Concurrent transactions can both observe zero users. Session handling needs expiry and race proof.

Lock before the initial count. Commit admin, session and audit together. Validate cookies, prune expired sessions and equalize login work.

- Modify `src/lib/auth.ts`, `src/lib/cookies.ts`, `src/app/api/auth/setup/route.ts`, `src/app/api/auth/login/route.ts`, `src/app/api/auth/logout/route.ts`.
- Create `src/lib/admin.ts`.
- [ ] Two simultaneous setups produce one 201 and one 409. Logged-out and expired cookies fail.
- [ ] Pass `npm run test:integration`.

### F07 · Team roles and last-admin safety

**API · fix · M** — Recheck administrator authority under lock. Depends on F06.

The last-admin check and delete can race. User changes need attribution.

Serialize additions and removals. Protect self and last admin, and preserve a credential revocation record.

- Modify `src/lib/team.ts`, `src/app/api/users/route.ts`.
- Create `src/lib/admin.ts`.
- [ ] Members cannot mutate users. Two admins attempting mutual removal leave one owner and one effective removal.
- [ ] Pass `npm run test:integration`.

### F08 · API key lifecycle

**API · fix · M** — Issue and revoke keys transactionally. Depends on F06, F07.

Key writes and audit events can diverge. Concurrent revocation needs a single event.

Recheck admin privileges, hash keys, return the secret once and serialize revocation with its audit event.

- Modify `src/lib/api-keys.ts`, `src/app/api/api-keys/route.ts`, `src/lib/actors.ts`.
- [ ] List responses and audit omit secrets. Repeated revocation is safe and future uncached reads fail with 401.
- [ ] Pass `npm run test:integration`.

## Phase 3 — Registry and runtime

Make prompt changes atomic, deploy versions independently and serve only the selected environment.

### F09 · Rollback to a real deployment

**API · fix · L** — Use environment history for default and explicit rollback. Depends on F02, F03, F05.

Subtracting one restores a never-deployed v2 after a production v1 to v3 jump.

Lock the prompt, resolve the latest matching transition or an explicit target and write a distinct rollback with its reason.

- Modify `src/lib/prompts.ts`, `src/app/api/prompts/[key]/rollback/route.ts`.
- [ ] v3 rolls back to v1 with staging unchanged. Missing history fails safely and explicit targets work.
- [ ] Pass `npm run test:integration && npm run test:recovery`.

### F10 · Named prompts and immutable revisions

**API · feature · L** — Serialize version creation and expose a single revision. Depends on F03, F05.

Competing saves can select the same version number. Empty messages are accepted.

Validate the change message, check the editor base, allocate under lock, update metadata and audit. Fetch full text only when needed by the dashboard.

- Modify `src/lib/prompts.ts`, `src/lib/validate.ts`, `src/app/api/prompts/[key]/versions/route.ts`.
- Create `src/app/api/prompts/[key]/versions/[version]/route.ts`.
- [ ] Duplicate keys and stale saves return 409, concurrent appends stay sequential and missing messages fail.
- [ ] Pass `npm run test:integration`.

### F11 · Independent promotion and conflict protection

**API · feature · L** — Commit deployment pointer, sequence and audit together. Depends on F09, F10.

Environment pointers exist without revision checks or transactional history.

Share the rollback transaction. Check version and opaque revision, save the transition, update timestamps and include history in reads.

- Modify `src/lib/prompts.ts`, `src/app/api/prompts/[key]/deployments/route.ts`.
- [ ] Three independent environments work. An intervening round trip conflicts. A forced audit failure leaves the prior state intact.
- [ ] Pass `npm run test:integration`.

### F12 · Side-by-side comparison engine

**API · feature · M** — Bound comparison work and support pages. Depends on F10.

Very different long inputs can exhaust memory and render all rows.

Limit matching work. Preserve context, whitespace and original line numbers. Return counts, a fallback indicator and optional pages.

- Modify `src/lib/diff.ts`, `src/lib/diff.test.ts`, `src/app/api/prompts/[key]/diff/route.ts`.
- [ ] Tests reconstruct originals, handle long and repeated lines, and preserve exact text through the fallback.
- [ ] Pass `npm test && npm run test:integration`.

### F13 · Bearer runtime and registry consistency

**API · test · M** — Test real HTTP writes and uncached runtime reads. Depends on F08, F11, F12.

Runtime route and model are connected. Add live regression coverage.

Exercise the authenticated routes, competing writes, cross-environment reads and an injected audit failure against disposable databases.

- Create `tests/registry.mjs`, `tests/identity.mjs`.
- [ ] Missing deployments yield 404. Correct content is served after promotion and rollback. Revoked credentials yield 401.
- [ ] Pass `npm run test:integration`.

## Phase 4 — Dashboard

Let operators review changes, recover from conflicts and trace production decisions on small or large screens.

### F14 · Login, keys and team screens

**Dashboard · feature · M** — Refresh identity and protect administrative controls. Depends on F06, F07, F08.

Session transitions and admin feedback need integration with the hardened API.

Replace navigation state on login and logout. Lock submissions during refresh, display one-time secrets and explain restricted access.

- Modify `src/components/auth-forms.tsx`, `src/components/client-api.ts`, `src/components/settings-forms.tsx`, `src/app/login/page.tsx`, `src/app/setup/page.tsx`, `src/app/(app)/settings/keys/page.tsx`, `src/app/(app)/settings/team/page.tsx`.
- Create `src/components/auth-page.tsx`.
- [ ] New admin can add a member, issue a key once and revoke it. Member sign-in hides key creation.
- [ ] Pass `npm run test:e2e`.

### F15 · Reviewable drafts and one-click recovery

**Dashboard · feature · L** — Preserve drafts and show actual deployment targets. Depends on F10, F11, F14.

Draft conflicts, revision inspection and exact rollback targets need visible controls.

Wire prompt creation, on-demand inspection and stale draft review. Submit both preconditions. Show live versions, previous targets and deployment history.

- Modify `src/app/(app)/prompts/page.tsx`, `src/app/(app)/prompts/new/page.tsx`, `src/app/(app)/prompts/[key]/page.tsx`, `src/components/prompt-forms.tsx`, `src/components/deploy-controls.tsx`.
- Create `src/components/prompt-detail.tsx`, `src/components/version-history.tsx`.
- [ ] Browser opens the new key, retains a conflicting draft, rebases and saves without changing production. One click returns v3 to v1.
- [ ] Pass `npm run test:e2e`.

### F16 · Diff viewer and searchable audit

**Dashboard · feature · M** — Render paged comparisons and attributed changes. Depends on F03, F12, F15.

Missing bounded navigation, retry and complete audit browsing.

Add labeled version pickers, swap, page navigation and retry. Show before/after, actor, date, note and prompt filters.

- Modify `src/components/diff-view.tsx`, `src/app/(app)/audit/page.tsx`.
- Create `src/components/comparison.tsx`, `src/components/events.tsx`.
- [ ] Retry recovers an interrupted diff. The filtered rollback shows the actor, timestamp and v3 to v1.
- [ ] Pass `npm run test:e2e`.

### F17 · Homepage walkthrough and accessible navigation

**Dashboard · feature · M** — Add a self-contained rollback example and responsive shell. Depends on F14, F16.

Static introduction lacks an interactive recovery example and verified small-screen states.

Use sample data for the homepage. Provide keyboard focus, loading, navigation, missing-page and error recovery states.

- Modify `src/app/page.tsx`, `src/app/layout.tsx`, `src/app/(app)/layout.tsx`, `src/app/globals.css`, `src/components/shell.tsx`.
- Create `src/app/error.tsx`, `src/app/not-found.tsx`, `src/components/rollback-demo.tsx`, `src/components/ui.tsx`, `src/components/workspace-nav.tsx`.
- [ ] Home example toggles independently. Nine routes pass serious and critical axe checks at two widths.
- [ ] Pass `npm run test:e2e && npm run test:accessibility`.

## Phase 5 — SDK

Give server applications a typed client with bounded latency, correct environment selection and predictable caching.

### F18 · Typed runtime fetch and bounded cache

**SDK · feature · L** — Validate responses, bound caching and provide invalidation. Depends on F11.

Runtime results can silently use a mismatched environment. Cache growth and request duration lack bounds.

Keep get and getPrompt. Validate environment and identity, add request and body timeouts, isolate cache entries and coalesce concurrent reads. Prepare version 0.2.0.

- Modify `packages/sdk/src/index.ts`, `packages/sdk/src/index.test.ts`, `packages/sdk/package.json`, `package-lock.json`.
- [ ] Unit tests cover expiry, disabled cache, eviction, invalidation, timeout, invalid responses and revocation.
- [ ] Pass `npm run sdk:build && npm test`.

### F19 · Installable server consumer

**SDK · test · M** — Compile and execute a clean tarball consumer. Depends on F13, F18.

No installed-consumer test against a running registry.

Pack the workspace. Check exports, install offline in an empty folder and compile a strict ESM consumer. Call production and staging.

- Create `tests/registry.mjs`, `packages/sdk/README.md`.
- [ ] Installed client reads the expected versions, invalidates cached content and handles revocation.
- [ ] Pass `npm run test:integration`.

## Final phase — Release and operations

Exercise the application as an installed system, provide a reproducible runbook and validate release targets before announcing availability.

### F20 · Production-server harness and backup recovery

**QA · test · L** — Exercise fresh, upgraded and restored PostgreSQL databases. Depends on F04, F13, F19.

Missing disposable upgrade, restart and restore coverage.

Require a loopback fixture, allocate random databases and launch built servers. Migrate historical data, replay, dump, restore and simulate a missing table.

- Modify `package.json`.
- Create `tests/verify.mjs`, `tests/upgrade.sql`.
- [ ] Strict verification passes after restore, both pointers survive restart and the negative readiness case is detected.
- [ ] Pass `npm run test:integration && npm run test:recovery`.

### F21 · Browser and accessibility regression suite

**QA · test · L** — Test the complete dashboard against real HTTP and PostgreSQL. Depends on F17, F20.

No browser exercise of the operator journey or responsive checks.

Run isolated Chromium sessions for the full workflow and axe checks. Check page errors, keyboard focus, layout, competing edits and lost requests.

- Create `playwright.config.ts`, `tests/browser/e2e.spec.ts`, `tests/browser/accessibility.spec.ts`, `tsconfig.tests.json`.
- [ ] Both suites pass independently and in the combined run with retries disabled.
- [ ] Pass `npm run test:release && npm run test:e2e && npm run test:accessibility`.

### F22 · Main-only CI and SDK promotion

**CI · infra · M** — Gate SDK publication on the tested main SHA. Depends on F21.

Publishing runs independently of CI and the workflow force-moves a tag.

Preserve main-only triggers. Run strict checks, reject nonmatching release metadata and require successful CI before calling the publish workflow.

- Modify `.github/workflows/ci.yml`, `.github/workflows/publish-sdk.yml`, `vercel.json`.
- Create `scripts/check-deploy.mjs`, `scripts/check-release.mjs`, `tests/release.test.mjs`.
- [ ] Workflow lint passes. Policy tests reject off-branch and mismatched releases. No publication occurs locally.
- [ ] Pass `npm test && node scripts/check-release.mjs && actionlint`.

### F23 · Reproducible installation and operator guidance

**Docs · chore · M** — Document setup, API, caching, backup and promotion. Depends on F22.

Contradictory cache guidance and a local tutorial that omits migration on an empty database.

Lead with the deploy action and a fetch. Describe roles, preconditions, migration compatibility, runtime credentials, smoke tests and recovery.

- Modify `README.md`.
- Create `docs/API.md`, `docs/OPERATIONS.md`, `packages/sdk/README.md`.
- [ ] Check links and match the runbook to the clean install, schema, package and browser checks.
- [ ] Pass `npm run db:migrate && npx prisma db verify --strict && npm run test:release`.

### F24 · Reference registry availability

**Hosting · infra · M** — Restore hosting and verify an approved main deployment. Depends on F23.

GET /, /login, /prompts, /api/health and /api/live returned HTTP 402 DEPLOYMENT_DISABLED.

With production approval, restore hosting access, confirm target database and deploy a reviewed main commit. Record CI and HTTP evidence.

- Verify or update `vercel.json`.
- Verify or update `docs/OPERATIONS.md`, `docs/status/RELEASE_VERIFICATION.md`.
- [ ] Public probes and homepage return 200. Protected dashboard requires authentication. Perform the smoke flow in a dedicated registry.
- [ ] Pass `curl -fsS "$FOLIO_URL/api/health" && curl -fsS "$FOLIO_URL/api/live"`.

### F25 · Timed Vercel and Neon onboarding

**Hosting · test · M** — Time an authorized fresh provider installation. Depends on F23.

The button exists. No fresh hosted installation was timed.

Use a clean provider project and dedicated Neon database. Follow the clone link and record the elapsed time through first admin and a protected read.

- Verify or update `README.md`.
- Verify or update `docs/OPERATIONS.md`, `docs/status/RELEASE_VERIFICATION.md`.
- [ ] A usable registry is ready in under five minutes and passes the documented smoke flow.
- [ ] Pass `curl -fsS "$FOLIO_URL/api/health"`.

### F26 · SDK publication and release sign-off

**Release · chore · S** — Promote the verified SDK and check the published artifact. Depends on F22, F24, F25.

npm view returned 0.1.0. The new 0.2.0 package is local.

After approval and hosted verification, use the matching main release subject, verify CI and registry metadata, and install the exact published version in a clean consumer.

- Verify or update `packages/sdk/package.json`, `package-lock.json`, `.github/workflows/publish-sdk.yml`.
- Verify or update `docs/status/RELEASE_VERIFICATION.md`.
- [ ] Published version, commit and runtime response match the reviewed candidate. Record the deployment and rollback point.
- [ ] Pass `npm view @rejisterjack/folio@0.2.0 version`.

## Master ordered task list

1. **F01 · Workspace** — Separate build and migration and update the lockfile · `package.json`, `package-lock.json`, `tsconfig.json`, `tsconfig.tests.json`, `.gitignore` · Depends on None · Clean installation reproduces the contract and both audits report zero known findings. `npm ci && npm run lint && npm run typecheck && npm run build && npm audit && npm audit --omit=dev`
2. **F02 · Database** — Migrate recorded history and add shared write guards · `src/prisma/contract.prisma`, `src/prisma/contract.json`, `src/prisma/contract.d.ts`, `migrations/app/20261230T0446_deployment_history_and_write_guards/migration.ts`, `migrations/app/20261230T0446_deployment_history_and_write_guards/migration.json`, `migrations/app/20261230T0446_deployment_history_and_write_guards/ops.json`, `migrations/snapshots/4a7575f4caf004fd547ab014c7ad6a8960b98f4eebf6c9d41096d4a15c9212b5/contract.json`, `migrations/snapshots/4a7575f4caf004fd547ab014c7ad6a8960b98f4eebf6c9d41096d4a15c9212b5/contract.d.ts` · Depends on F01 · Fresh and upgraded databases match the contract. Replay preserves history without guessing missing predecessors. `npm run db:migrate && npx prisma db verify --strict && npm run test:recovery`
3. **F03 · API** — Share caller transactions and paginate audit events · `src/lib/audit.ts`, `src/app/api/audit/route.ts` · Depends on F02 · Offset one matches the second event. Negative offsets fail. Failed audit writes undo related mutations. `npm run test:integration`
4. **F04 · API** — Split liveness and readiness and attach request IDs · `src/app/api/live/route.ts`, `src/app/api/health/route.ts`, `src/lib/http.ts`, `src/lib/secrets.ts`, `.env.example`, `next.config.ts` · Depends on F02 · Missing tables yield 503 while liveness stays 200. The sample secret fails and handled errors expose a request ID. `npm test && npm run test:recovery`
5. **F05 · API** — Enforce write origin, media type, size and rate limits · `src/lib/auth-limits.ts`, `src/lib/actors.ts`, `src/lib/http.ts`, `src/lib/validate.ts`, `src/lib/identity.test.ts` · Depends on F02, F04 · Tests cover invalid UTF-8, 413, 415, 403, 429 with retry guidance and recovery after expiry. `npm test && npm run test:integration`
6. **F06 · API** — Serialize setup and protect login, session and logout · `src/lib/admin.ts`, `src/lib/auth.ts`, `src/lib/cookies.ts`, `src/app/api/auth/setup/route.ts`, `src/app/api/auth/login/route.ts`, `src/app/api/auth/logout/route.ts` · Depends on F03, F05 · Two simultaneous setups produce one 201 and one 409. Logged-out and expired cookies fail. `npm run test:integration`
7. **F07 · API** — Recheck administrator authority under lock · `src/lib/admin.ts`, `src/lib/team.ts`, `src/app/api/users/route.ts` · Depends on F06 · Members cannot mutate users. Two admins attempting mutual removal leave one owner and one effective removal. `npm run test:integration`
8. **F08 · API** — Issue and revoke keys transactionally · `src/lib/api-keys.ts`, `src/app/api/api-keys/route.ts`, `src/lib/actors.ts` · Depends on F06, F07 · List responses and audit omit secrets. Repeated revocation is safe and future uncached reads fail with 401. `npm run test:integration`
9. **F09 · API** — Use environment history for default and explicit rollback · `src/lib/prompts.ts`, `src/app/api/prompts/[key]/rollback/route.ts` · Depends on F02, F03, F05 · v3 rolls back to v1 with staging unchanged. Missing history fails safely and explicit targets work. `npm run test:integration && npm run test:recovery`
10. **F10 · API** — Serialize version creation and expose a single revision · `src/lib/prompts.ts`, `src/lib/validate.ts`, `src/app/api/prompts/[key]/versions/route.ts`, `src/app/api/prompts/[key]/versions/[version]/route.ts` · Depends on F03, F05 · Duplicate keys and stale saves return 409, concurrent appends stay sequential and missing messages fail. `npm run test:integration`
11. **F11 · API** — Commit deployment pointer, sequence and audit together · `src/lib/prompts.ts`, `src/app/api/prompts/[key]/deployments/route.ts` · Depends on F09, F10 · Three independent environments work. An intervening round trip conflicts. A forced audit failure leaves the prior state intact. `npm run test:integration`
12. **F12 · API** — Bound comparison work and support pages · `src/lib/diff.ts`, `src/lib/diff.test.ts`, `src/app/api/prompts/[key]/diff/route.ts` · Depends on F10 · Tests reconstruct originals, handle long and repeated lines, and preserve exact text through the fallback. `npm test && npm run test:integration`
13. **F13 · API** — Test real HTTP writes and uncached runtime reads · `tests/registry.mjs`, `tests/identity.mjs` · Depends on F08, F11, F12 · Missing deployments yield 404. Correct content is served after promotion and rollback. Revoked credentials yield 401. `npm run test:integration`
14. **F14 · Dashboard** — Refresh identity and protect administrative controls · `src/components/auth-page.tsx`, `src/components/auth-forms.tsx`, `src/components/client-api.ts`, `src/components/settings-forms.tsx`, `src/app/login/page.tsx`, `src/app/setup/page.tsx`, `src/app/(app)/settings/keys/page.tsx`, `src/app/(app)/settings/team/page.tsx` · Depends on F06, F07, F08 · New admin can add a member, issue a key once and revoke it. Member sign-in hides key creation. `npm run test:e2e`
15. **F15 · Dashboard** — Preserve drafts and show actual deployment targets · `src/app/(app)/prompts/page.tsx`, `src/app/(app)/prompts/new/page.tsx`, `src/app/(app)/prompts/[key]/page.tsx`, `src/components/prompt-detail.tsx`, `src/components/prompt-forms.tsx`, `src/components/version-history.tsx`, `src/components/deploy-controls.tsx` · Depends on F10, F11, F14 · Browser opens the new key, retains a conflicting draft, rebases and saves without changing production. One click returns v3 to v1. `npm run test:e2e`
16. **F16 · Dashboard** — Render paged comparisons and attributed changes · `src/components/comparison.tsx`, `src/components/diff-view.tsx`, `src/components/events.tsx`, `src/app/(app)/audit/page.tsx` · Depends on F03, F12, F15 · Retry recovers an interrupted diff. The filtered rollback shows the actor, timestamp and v3 to v1. `npm run test:e2e`
17. **F17 · Dashboard** — Add a self-contained rollback example and responsive shell · `src/app/page.tsx`, `src/app/layout.tsx`, `src/app/(app)/layout.tsx`, `src/app/globals.css`, `src/app/error.tsx`, `src/app/not-found.tsx`, `src/components/rollback-demo.tsx`, `src/components/ui.tsx`, `src/components/shell.tsx`, `src/components/workspace-nav.tsx` · Depends on F14, F16 · Home example toggles independently. Nine routes pass serious and critical axe checks at two widths. `npm run test:e2e && npm run test:accessibility`
18. **F18 · SDK** — Validate responses, bound caching and provide invalidation · `packages/sdk/src/index.ts`, `packages/sdk/src/index.test.ts`, `packages/sdk/package.json`, `package-lock.json` · Depends on F11 · Unit tests cover expiry, disabled cache, eviction, invalidation, timeout, invalid responses and revocation. `npm run sdk:build && npm test`
19. **F19 · SDK** — Compile and execute a clean tarball consumer · `tests/registry.mjs`, `packages/sdk/README.md` · Depends on F13, F18 · Installed client reads the expected versions, invalidates cached content and handles revocation. `npm run test:integration`
20. **F20 · QA** — Exercise fresh, upgraded and restored PostgreSQL databases · `tests/verify.mjs`, `tests/upgrade.sql`, `package.json` · Depends on F04, F13, F19 · Strict verification passes after restore, both pointers survive restart and the negative readiness case is detected. `npm run test:integration && npm run test:recovery`
21. **F21 · QA** — Test the complete dashboard against real HTTP and PostgreSQL · `playwright.config.ts`, `tests/browser/e2e.spec.ts`, `tests/browser/accessibility.spec.ts`, `tsconfig.tests.json` · Depends on F17, F20 · Both suites pass independently and in the combined run with retries disabled. `npm run test:release && npm run test:e2e && npm run test:accessibility`
22. **F22 · CI** — Gate SDK publication on the tested main SHA · `scripts/check-deploy.mjs`, `scripts/check-release.mjs`, `tests/release.test.mjs`, `.github/workflows/ci.yml`, `.github/workflows/publish-sdk.yml`, `vercel.json` · Depends on F21 · Workflow lint passes. Policy tests reject off-branch and mismatched releases. No publication occurs locally. `npm test && node scripts/check-release.mjs && actionlint`
23. **F23 · Docs** — Document setup, API, caching, backup and promotion · `README.md`, `docs/API.md`, `docs/OPERATIONS.md`, `packages/sdk/README.md` · Depends on F22 · Check links and match the runbook to the clean install, schema, package and browser checks. `npm run db:migrate && npx prisma db verify --strict && npm run test:release`
24. **F24 · Hosting** — Restore hosting and verify an approved main deployment · `vercel.json`, `docs/OPERATIONS.md`, `docs/status/RELEASE_VERIFICATION.md` · Depends on F23 · Public probes and homepage return 200. Protected dashboard requires authentication. Perform the smoke flow in a dedicated registry. `curl -fsS "$FOLIO_URL/api/health" && curl -fsS "$FOLIO_URL/api/live"`
25. **F25 · Hosting** — Time an authorized fresh provider installation · `README.md`, `docs/OPERATIONS.md`, `docs/status/RELEASE_VERIFICATION.md` · Depends on F23 · A usable registry is ready in under five minutes and passes the documented smoke flow. `curl -fsS "$FOLIO_URL/api/health"`
26. **F26 · Release** — Promote the verified SDK and check the published artifact · `packages/sdk/package.json`, `package-lock.json`, `.github/workflows/publish-sdk.yml`, `docs/status/RELEASE_VERIFICATION.md` · Depends on F22, F24, F25 · Published version, commit and runtime response match the reviewed candidate. Record the deployment and rollback point. `npm view @rejisterjack/folio@0.2.0 version`

## Parallelizable tracks

- After F02, split audit and service checks between F03 and F04. Keep one owner for shared HTTP code.
- Once shared transactions and validation exist, identity F06–F08 can run alongside the registry F09–F12. Keep deployment and version writes with one owner in prompts.ts.
- After F11 the SDK and dashboard tracks can proceed independently. Coordinate package metadata and lockfile updates through one maintainer.
- Bring the two tracks together in F19–F21. Run isolated databases per suite and review workflow policy after the harness passes.
- F24 and F25 can be verified independently after authorization. Both gate F26 under this release plan.

## Assumptions and risks

The order prioritizes foundations and fixes. SDK packaging and browser tests validate the same build. Concurrent deployments require a stable revision, even if the current version number returns to its original value. The new message requirement may affect older writers. Deployment history before the migration can be incomplete. Cached clients may see a prior version until expiry. The provider workflow can start independently of CI. See [operations](../OPERATIONS.md) for rollout controls. Hosted promotion requires a separate authorized action.
