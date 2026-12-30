# Folio release verification · 30 December 2026

**Decision — hold public release.** Local development and verification passed on the candidate recorded with this file on `dev`. Reference hosting returned 402. Hosted CI for this candidate, fresh Vercel and Neon setup time, production migration and npm promotion remain unverified. No deployment, publish, remote Git write or live database mutation was performed.

## Repeatable local checks

Run `scripts/verify-release.sh all` from the repository with Bash, Git, Node 24, npm, a local Docker daemon, the `postgres:16` image and the project's Playwright Chromium shell installed. Use `docker pull postgres:16` and `npx playwright install chromium` to provision missing prerequisites. The script checks the committed HEAD in a temporary archive and starts its own loopback database. Local edits and application credentials are excluded. It prints paths to `verify.log` and `result.json`. The JSON records the commit, mode, exit code and timed steps. Failed checks stop the run and retain the diagnostic files. The temporary checkout and container are removed on exit.

Every mode runs a clean install, contract comparison, migration and strict schema verification. `quick` adds lint, types and native tests. `full` adds production and browser checks. `release` adds audit and dry-run SDK packaging and metadata validation. `performance` runs the HTTP identity and registry suite with the two-server benchmark independently. `all` includes the release and performance checks. Use `VERIFY_DB_PORT` to force a free local database port. Test servers use dynamic loopback ports. The audit queries the public npm advisory service. No mode deploys or publishes.

## Concurrent registry verification

Two independent Next.js servers shared a temporary database and signing secret. Concurrent writers raced on the same production revision and on the same draft. Each pair returned one success and one HTTP 409. The uncached installed SDK on the other server observed the winning deployment and rejected a revoked key. The deployment API and detail page now read pointers and history from a single repeatable-read transaction. Ten promotions interleaved with 21 reads took 88 ms locally. Every observed deployment matched the most recent corresponding history entry, including revision and predecessor.

The full release suite passed again with recovery, packed consumer 0.2.0, the browser workflow (10.8 seconds) and accessibility (7.4 seconds). No Node tests were skipped. An independent c8 10.1.3 run of `npm test` counted all non-test TypeScript in `src/lib` and `packages/sdk/src`. It measured 40.21% line coverage overall and 100% in the SDK. This only measures unit tests. The production-server integration, recovery and browser suites run separately.

A follow-up run combined the unit command with `npm run test:release` using c8 10.1.3. All 26 unit tests and two additional PostgreSQL tests passed without skips. The HTTP, recovery, packaged consumer, Chromium and accessibility checks passed. The final report measured 91.77% of lines (1,205/1,313) and 82.11% of branches (496/604) across the selected library and SDK files. This counts the TypeScript files visible to c8, including direct database calls. It does not measure browser UI coverage. Running the SDK through multiple loaders changes its mapped coverage relative to the unit-only run.

After the production and SDK builds, run the following with the disposable release database environment from the operations guide and c8 on PATH.

```sh
c8 --all --include='src/lib/**/*.ts' --include='packages/sdk/src/**/*.ts' \
  --exclude='**/*.test.ts' --exclude='**/*.d.ts' --reporter=text \
  sh -c 'npm test && npm run test:release'
```

The new tests run inside the release harness on a newly allocated database. They check that removing an author invalidates sessions and keys, retains published prompts and historical attribution, and permits an authorized rollback. Sixteen simultaneous reservations for one email produced ten successes and six 429 errors while another identity retained its budget.

The clean `all` run on `6e965fe` also completed 26 Node tests, the installed consumer, recovery and both Chromium suites (12.8 and 10.1 seconds). The benchmark repeated the 10 promotions and 21 reads in 447 ms while other local checks were active. The SDK metadata check, package dry run, actionlint and full npm audit passed with no published artifacts.

## Local evidence

Used Node 24.24.0, npm 11.21.3, Next.js 16.5.3, disposable PostgreSQL 16 on loopback and Playwright Chromium. The local fixture used Docker and a random host port. See [the reproducible procedure](../OPERATIONS.md#repeatable-release-checks). The combined check stopped on any nonzero command and exited 0.

| Check | Observed outcome |
| --- | --- |
| Original `node --experimental-strip-types --test src/lib/diff.test.ts packages/sdk/src/index.test.ts` | 5 passed across the original diff and SDK suites. |
| `npm ci --no-fund` and contract hash comparison | 692 packages installed. All four files in src/prisma matched the pre-install hashes. |
| `npm audit` and `npm audit --omit=dev` | Both returned `found 0 vulnerabilities`. The earlier dependency scan before remediation reported 11 moderate, 14 high and 2 critical findings. |
| `npm run db:migrate` in CI mode on an empty database, then `npx prisma db verify --strict` | Applied 3 migrations, 42 operations. Marker and schema matched. On the current fixture migration returned already up to date. |
| `npm run lint`, `npm run typecheck` | Passed ESLint, Next route type generation, TypeScript for app, SDK and tests. |
| `npm test` | 26 passed, 0 failed, skipped or cancelled. Includes 11 SDK, 5 diff, 8 identity and 2 release-policy tests. |
| `npm run sdk:build` and `npm run build` | SDK declarations and ESM compiled. Next production build compiled and generated 22/22 static pages. |
| `npm run test:release` · identity | Concurrent setup, member and admin separation, concurrent removal, audit failure atomicity, key revocation, expired and logged-out sessions, throttling and origin checks passed. See `tests/identity.mjs`. |
| Same run · registry and package | `Verified packed TypeScript consumer 0.2.0`. Installed offline, compiled, then called the real server. Three environments, revision conflicts, sequential appends, rollback, cached reads, revocation, audit paging and forced final-write failure passed in `tests/registry.mjs`. |
| Same run · recovery | `tests/upgrade.sql` and `tests/verify.mjs` upgraded the prior schema, replayed migrations, rolled back production v3 to v1, retained staging v2, restarted and restored a custom-format dump to another database. Strict verification and reads passed. The missing-history simulation returned readiness 503 while liveness stayed 200. |
| Same run · Chromium workflow | 1 passed in 11.3 seconds. Setup, team, issue key, edit, deploy, saved-version inspection, interrupted diff retry, rollback, conflicting draft, audit, revoke, logout and member restrictions. |
| Same run · accessibility | 1 passed in 7.6 seconds. Nine routes at 360 and 1280 pixels, no serious or critical axe violations or page-wide overflow. Tab focus and uncaught page errors checked. |
| `npm run test:e2e` and `npm run test:accessibility` on fresh databases | 1 passed in 11.0 seconds and 1 passed in 7.5 seconds, respectively. No automatic retries. |
| Extended `npm run test:e2e`, lint, type checks and `npm run test:release` | All passed again after adding the member workflow for prompt key `new` and two-way diff paging. Standalone browser run took 13.2 seconds. Combined suite reported 11.8 seconds for the workflow and 8.0 seconds for accessibility. |
| `npm ls --all` and local document validation | Dependency tree exited 0. Checked 23 relative links across eight Markdown files, 26 task IDs, dependency order, source-feature mapping and file existence. |
| `actionlint` v1.7.9 and `node scripts/check-release.mjs` | Local workflow syntax and ordinary commit metadata checks passed. No secrets or registry write used. |

The first browser run timed out on the From selector. Explicit accessible names and role-based selectors resolved it. The expanded operator test and its rerun passed. Injected 500 and 503 responses are expected assertions in disposable databases. Automated Chromium checks cover the listed scenarios only. No manual screen-reader, other-browser or sustained-load certification is claimed.

The CLI warns about Prisma skills synchronization and npm reports deprecated ESLint 9 plus unapproved dependency install-script notices. Installed React and JSX accessibility lint plugins declare peer ranges through ESLint 9. Revisit the toolchain, Prisma release candidates and transitive overrides together when upgrading. A clean audit reflects the advisory set available at the time.

## External checks

| Read-only check | Observed outcome | Release condition |
| --- | --- | --- |
| `git ls-remote origin refs/heads/dev refs/heads/main` | dev `ebbee51`, main `79b0751` | Verify approved main SHA and its hosted CI before rollout. |
| GET `https://folio.rejisterjack.com` at /, /login, /prompts, /api/live and /api/health | All returned HTTP/2 402 and `x-vercel-error: DEPLOYMENT_DISABLED` on repeat checks. | Restore hosting access, verify healthy endpoints and authenticated behavior. The response does not establish the reason hosting was disabled. |
| Fresh provider clone | No new external resources created | Time a fresh registry, verify under five minutes and record results. |
| `npm view @rejisterjack/folio version` | 0.1.0 | Confirm 0.2.0 after an approved release and repeat consumer checks against npm. |

Follow [production approval](../OPERATIONS.md#production-approval) and record release evidence against F24–F26 in [implementation progress](IMPLEMENTATION_PROGRESS.md).

## Latest release evidence

[Production readiness](PRODUCTION_READINESS.md) · [Feature matrix](FEATURE_TEST_MATRIX.md) · [Release checklist](RELEASE_CHECKLIST.md)
