# Folio project status report

Baseline audit of dev at `ebbee51` · 30 December 2026. This snapshot records why the work was scheduled. For the resulting candidate see [implementation progress](IMPLEMENTATION_PROGRESS.md) and [release verification](RELEASE_VERIFICATION.md). The phase labels organize delivery and are inferred from the product requirements.

## 1. Project overview

| Property | Web application and API | TypeScript SDK |
| --- | --- | --- |
| Language and runtime | TypeScript on Node 24 with PostgreSQL | TypeScript compiled to ESM for servers with Fetch |
| Framework | Next.js App Router, React, Tailwind and Prisma PostgreSQL | Standalone npm workspace with no runtime package dependencies |
| Project type | Self-hosted server-rendered dashboard and JSON REST API | Library consumed by an agent or server |
| Entry points | src/app/layout.tsx, src/app/page.tsx, src/app/api/v1/prompts/[key]/route.ts | packages/sdk/src/index.ts → dist/index.js and dist/index.d.ts |
| Key dependencies | next for routing and server rendering, react and react-dom for UI, dotenv for environment loading, @prisma/orm-postgres for database access | Uses native Fetch, URL, timers and an in-memory Map |

The baseline root manifest at `ebbee51:package.json` defines the workspace. Prisma CLI emits contract types and runs migrations. Tailwind CSS and @tailwindcss/turbopack process styles. TypeScript, tsx, @types/node, @types/react and @types/react-dom support compilation and tests. ESLint and eslint-config-next check the application. Candidate test tooling adds pg, @types/pg, @playwright/test, @axe-core/playwright and Prettier. The npm lockfile records all transitive versions.

## 2. Folder structure map

| Directory | Responsibility |
| --- | --- |
| .github/workflows | Main checks and npm publication. |
| migrations/app and migrations/snapshots | Ordered schema transitions, marker references and generated immutable contracts. |
| packages/sdk/src | Server client, request and cache tests. |
| public | Icons, logo and static SVG files. |
| src/app | Public landing, setup, login, shared layouts and styles. |
| src/app/(app) | Authenticated prompt list, new prompt and detail, audit, settings/team and settings/keys. |
| src/app/api | auth, users, api-keys, prompts and nested versions, deployments, diff, rollback, audit, health and v1 runtime reads. Candidate adds live and individual version reads. |
| src/components | Forms, workspace shell, comparisons and deployment controls. |
| src/lib | Validation, sessions, credentials, team, storage operations, diff and event recording. |
| src/prisma | Database adapter, declarative model and generated contract. |
| docs/status and docs | Candidate audit, plan, evidence, operator and API documentation. |
| scripts | Candidate deployment and publication policy checks. |
| tests/browser and tests | Candidate Chromium, PostgreSQL, packaged client and recovery fixtures. |

## 3. Product phases summary

### Phase 1 — Foundations

Make database changes explicit, keep regenerated contracts reproducible and expose useful service probes.

- Build and dependency hygiene — Inferred from README.md § CI/CD
- Recoverable deployment history and write locks — VISION.md § What it does
- Atomic audit writes and paging — VISION.md § What it does
- Service health and redacted diagnostics — Inferred from README.md § CI/CD

### Phase 2 — Identity and administration

Keep the registry under its owner’s control and protect both browser sessions and runtime credentials.

- Write validation and abuse controls — Inferred from README.md § Status
- First owner and session lifecycle — README.md § Deploy
- Team roles and last-admin safety — README.md § Status
- API key lifecycle — README.md § Status

### Phase 3 — Registry and runtime

Make prompt changes atomic, deploy versions independently and serve only the selected environment.

- Rollback to a real deployment — VISION.md § What it does
- Named prompts and immutable revisions — VISION.md § What it does
- Independent promotion and conflict protection — VISION.md § What it does
- Side-by-side comparison engine — VISION.md § What it does
- Bearer runtime and registry consistency — VISION.md § What done looks like

### Phase 4 — Dashboard

Let operators review changes, recover from conflicts and trace production decisions on small or large screens.

- Login, keys and team screens — README.md § Status
- Reviewable drafts and one-click recovery — VISION.md § What done looks like
- Diff viewer and searchable audit — VISION.md § What done looks like
- Homepage walkthrough and accessible navigation — VISION.md § How I portray it

### Phase 5 — SDK

Give server applications a typed client with bounded latency, correct environment selection and predictable caching.

- Typed runtime fetch and bounded cache — README.md § SDK
- Installable server consumer — Inferred from README.md § SDK

### Final phase — Release and operations

Exercise the application as an installed system, provide a reproducible runbook and validate release targets before announcing availability.

- Production-server harness and backup recovery — Inferred from README.md § CI/CD
- Browser and accessibility regression suite — Inferred from README.md § CI/CD
- Main-only CI and SDK promotion — README.md § CI/CD
- Reproducible installation and operator guidance — VISION.md § What done looks like
- Reference registry availability — README.md § Deploy
- Timed Vercel and Neon onboarding — VISION.md § What done looks like
- SDK publication and release sign-off — README.md § CI/CD

## 4. Verification results

Reviewed `README.md`, the private product notes in `VISION.md` and framework instructions in `AGENTS.md`. Used `rg`, `git ls-tree -r --name-only ebbee51`, `git show` and `git log --oneline`. History includes `d5bdd51` for roles and tests, `968887e` for SDK publishing and `ebbee51` for revised release policy. The baseline had no previous status directory.

The original diff and client command passed five tests. A passing baseline test run did not exercise the database or browser. The candidate passed clean installation, dependency audits, strict schema checks, lint, type checks, 26 tests, both builds and the PostgreSQL and Chromium release suites. Five public GET requests returned HTTP 402. See [command outcomes and boundaries](RELEASE_VERIFICATION.md).

## 5. Master feature status table

The [JSON snapshot](project-status.json) uses the same baseline classifications. Use `git show ebbee51:path` to inspect baseline line references. Section 3 maps each feature to its source section.

| Feature | Phase | Status | Evidence | What's Missing |
| --- | --- | --- | --- | --- |
| Build and dependency hygiene | Phase 1 — Foundations | 🔄 Partial | `ebbee51:package.json:10 · ebbee51:package.json:13` | Build runs migrations implicitly. The existing test command runs two files. |
| Recoverable deployment history and write locks | Phase 1 — Foundations | ⏳ Pending | `ebbee51:src/prisma/contract.prisma:78 · ebbee51:src/lib/prompts.ts:185` | A current pointer alone cannot identify the previous deployment. No shared empty-registry lock. |
| Atomic audit writes and paging | Phase 1 — Foundations | 🔄 Partial | `ebbee51:src/lib/audit.ts:11 · ebbee51:src/lib/audit.ts:25` | Writes use the global client. The list stops at a fixed limit. |
| Service health and redacted diagnostics | Phase 1 — Foundations | 🔄 Partial | `ebbee51:src/app/api/health/route.ts:6 · ebbee51:src/lib/http.ts:44` | A basic query cannot detect a missing schema. Raw internal errors reach logs. |
| Write validation and abuse controls | Phase 2 — Identity and administration | 🔄 Partial | `ebbee51:src/lib/http.ts:19 · ebbee51:src/lib/actors.ts:46` | Unbounded JSON and missing shared login and user write limits. |
| First owner and session lifecycle | Phase 2 — Identity and administration | 🔄 Partial | `ebbee51:src/lib/auth.ts:31 · ebbee51:src/lib/cookies.ts:32` | Concurrent transactions can both observe zero users. Session handling needs expiry and race proof. |
| Team roles and last-admin safety | Phase 2 — Identity and administration | 🔄 Partial | `ebbee51:src/lib/team.ts:39 · ebbee51:src/lib/team.ts:45` | The last-admin check and delete can race. User changes need attribution. |
| API key lifecycle | Phase 2 — Identity and administration | 🔄 Partial | `ebbee51:src/lib/api-keys.ts:17 · ebbee51:src/lib/api-keys.ts:40` | Key writes and audit events can diverge. Concurrent revocation needs a single event. |
| Rollback to a real deployment | Phase 3 — Registry and runtime | 🛑 Broken | `ebbee51:src/lib/prompts.ts:240 · ebbee51:src/lib/prompts.ts:248` | Subtracting one restores a never-deployed v2 after a production v1 to v3 jump. |
| Named prompts and immutable revisions | Phase 3 — Registry and runtime | 🔄 Partial | `ebbee51:src/lib/prompts.ts:131 · ebbee51:src/lib/validate.ts:56` | Competing saves can select the same version number. Empty messages are accepted. |
| Independent promotion and conflict protection | Phase 3 — Registry and runtime | 🔄 Partial | `ebbee51:src/lib/prompts.ts:185 · ebbee51:src/lib/prompts.ts:207` | Environment pointers exist without revision checks or transactional history. |
| Side-by-side comparison engine | Phase 3 — Registry and runtime | 🔄 Partial | `ebbee51:src/lib/diff.ts:21 · ebbee51:src/components/diff-view.tsx:92` | Very different long inputs can exhaust memory and render all rows. |
| Bearer runtime and registry consistency | Phase 3 — Registry and runtime | ✅ Done | `ebbee51:src/app/api/v1/prompts/[key]/route.ts:10 · ebbee51:src/lib/prompts.ts:251` | Runtime route and model are connected. Add live regression coverage. |
| Login, keys and team screens | Phase 4 — Dashboard | 🔄 Partial | `ebbee51:src/components/auth-forms.tsx:98 · ebbee51:src/components/settings-forms.tsx:42` | Session transitions and admin feedback need integration with the hardened API. |
| Reviewable drafts and one-click recovery | Phase 4 — Dashboard | 🔄 Partial | `ebbee51:src/components/prompt-forms.tsx:85 · ebbee51:src/components/deploy-controls.tsx:42 · ebbee51:src/app/(app)/prompts/[key]/page.tsx:67` | Draft conflicts, revision inspection and exact rollback targets need visible controls. |
| Diff viewer and searchable audit | Phase 4 — Dashboard | 🔄 Partial | `ebbee51:src/components/diff-view.tsx:82 · ebbee51:src/app/(app)/audit/page.tsx:22` | Missing bounded navigation, retry and complete audit browsing. |
| Homepage walkthrough and accessible navigation | Phase 4 — Dashboard | 🔄 Partial | `ebbee51:src/app/page.tsx:23 · ebbee51:src/app/globals.css:1` | Static introduction lacks an interactive recovery example and verified small-screen states. |
| Typed runtime fetch and bounded cache | Phase 5 — SDK | 🔄 Partial | `ebbee51:packages/sdk/src/index.ts:30 · ebbee51:packages/sdk/src/index.ts:64 · ebbee51:packages/sdk/src/index.ts:84` | Runtime results can silently use a mismatched environment. Cache growth and request duration lack bounds. |
| Installable server consumer | Phase 5 — SDK | ⏳ Pending | `ebbee51:package.json:14 · ebbee51:packages/sdk/package.json:1` | No installed-consumer test against a running registry. |
| Production-server harness and backup recovery | Final phase — Release and operations | ⏳ Pending | `ebbee51:package.json:14 · ebbee51:.github/workflows/ci.yml:38` | Missing disposable upgrade, restart and restore coverage. |
| Browser and accessibility regression suite | Final phase — Release and operations | ⏳ Pending | `ebbee51:package.json:14 · ebbee51:.github/workflows/ci.yml:38` | No browser exercise of the operator journey or responsive checks. |
| Main-only CI and SDK promotion | Final phase — Release and operations | 🔄 Partial | `ebbee51:.github/workflows/ci.yml:38 · ebbee51:.github/workflows/publish-sdk.yml:34` | Publishing runs independently of CI and the workflow force-moves a tag. |
| Reproducible installation and operator guidance | Final phase — Release and operations | 🛑 Broken | `ebbee51:README.md:48 · ebbee51:README.md:64 · ebbee51:package.json:10` | Contradictory cache guidance and a local tutorial that omits migration on an empty database. |
| Reference registry availability | Final phase — Release and operations | 🛑 Broken | `ebbee51:README.md:7` | GET /, /login, /prompts, /api/health and /api/live returned HTTP 402 DEPLOYMENT_DISABLED. |
| Timed Vercel and Neon onboarding | Final phase — Release and operations | ❓ Unknown | `ebbee51:README.md:13 · ebbee51:src/app/page.tsx:33` | The button exists. No fresh hosted installation was timed. |
| SDK publication and release sign-off | Final phase — Release and operations | ⏳ Pending | `ebbee51:packages/sdk/package.json:3` | npm view returned 0.1.0. The new 0.2.0 package is local. |

## 6. Completion summary

Completion counts only fully demonstrated rows. Each row is equally weighted. The checklist includes inferred quality requirements. The [progress ledger](IMPLEMENTATION_PROGRESS.md) contains the post-implementation counts.

| Phase | Total | Done | Partial | Pending | Broken | Unknown | Done % |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Phase 1 — Foundations | 4 | 0 | 3 | 1 | 0 | 0 | 0.0% |
| Phase 2 — Identity and administration | 4 | 0 | 4 | 0 | 0 | 0 | 0.0% |
| Phase 3 — Registry and runtime | 5 | 1 | 3 | 0 | 1 | 0 | 20.0% |
| Phase 4 — Dashboard | 4 | 0 | 4 | 0 | 0 | 0 | 0.0% |
| Phase 5 — SDK | 2 | 0 | 1 | 1 | 0 | 0 | 0.0% |
| Final phase — Release and operations | 7 | 0 | 1 | 3 | 2 | 1 | 0.0% |
| Total | 26 | 1 | 16 | 5 | 3 | 1 | 3.8% |

### Top five baseline gaps

1. Rollback can serve a version never deployed to production.
2. Setup, team and key changes lack a shared serialization point.
3. Concurrent saves and deployment writes can disagree with audit history.
4. No production-server browser, installed SDK or restore regression gate.
5. Hosting is disabled and the provider onboarding target is unverified.

## 7. Critical path to final phase

1. Separate migration from compilation, establish the schema and generate the client contract.
2. Add transactional audit, health, session and administrator protections.
3. Fix version allocation and environment transition history, then verify runtime reads.
4. Connect the dashboard and SDK to the tested API. Check browser recovery and isolated cache behavior.
5. Run fresh installation, upgrade, restore and package checks before enabling publication.
6. **Blocked externally** — verify the reference deployment, timed provider installation and released package. See F24–F26.

## 8. Assumptions, contradictions and unknowns

- The product notes specify outcomes without a numbered roadmap. The six phases are a delivery sequence. This is a single-registry application with a server SDK. No separate mobile, worker or browser extension was specified.
- A short development label maps to the stored `development` environment. Runtime reads default to production. The original README claimed every call made a request despite a 60-second SDK cache at `ebbee51:packages/sdk/src/index.ts:54`.
- The original tutorial skipped migrations for local development. The original rollback logic used version arithmetic. History can only be reconstructed where previous audit events support it.
- Inferred work covers write validation, race safety, failure handling, audit durability, monitoring, backup recovery, accessibility, dependency hygiene, test automation and release controls.
- Origin references confirm the repository. Provider configuration, deployment timing, actual hosted CI for the candidate and npm promotion require external evidence. No credentials or private strategy text are included.
