# Folio feature verification

Local run on macOS arm64, 30 December 2026. Tested commit `8ef338a4584cb1afc59f77efec6912f290769a42`.

The matrix covers 26 historical features and 26 implementation tasks. 22 rows have local evidence, 0 need additional review and 4 need external verification.

Use the row IDs with [the JSON index](feature-test-matrix.json). Source pointers are zero-based JSON indices in [the audit](project-status.json). Each row links to a relevant suite, implementation check or manual inspection target. A shared suite can cover several rows. Passing it does not establish all feature acceptance criteria.

## Feature index

| ID | Feature | Task IDs | Implementation sample | Test or inspection | Review |
| --- | --- | --- | --- | --- | --- |
| folio-001 | Build and dependency hygiene | F01 | [`package.json`](../../package.json), [`package-lock.json`](../../package-lock.json) | [`scripts/check-release.mjs`](../../scripts/check-release.mjs), [`tests/release.test.mjs`](../../tests/release.test.mjs) | local evidence |
| folio-002 | Recoverable deployment history and write locks | F02 | [`src/prisma/contract.prisma`](../../src/prisma/contract.prisma), [`src/lib/prompts.ts`](../../src/lib/prompts.ts) | [`tests/registry.mjs`](../../tests/registry.mjs), [`tests/verify.mjs`](../../tests/verify.mjs) | local evidence |
| folio-003 | Atomic audit writes and paging | F03 | [`src/lib/audit.ts`](../../src/lib/audit.ts), [`src/app/api/audit/route.ts`](../../src/app/api/audit/route.ts) | [`tests/registry.mjs`](../../tests/registry.mjs), [`tests/verify.mjs`](../../tests/verify.mjs) | local evidence |
| folio-004 | Service health and redacted diagnostics | F04 | [`src/app/api/health/route.ts`](../../src/app/api/health/route.ts), [`src/lib/http.ts`](../../src/lib/http.ts) | [`tests/registry.mjs`](../../tests/registry.mjs), [`tests/verify.mjs`](../../tests/verify.mjs) | local evidence |
| folio-005 | Write validation and abuse controls | F05 | [`src/lib/http.ts`](../../src/lib/http.ts), [`src/lib/actors.ts`](../../src/lib/actors.ts) | [`tests/identity.mjs`](../../tests/identity.mjs), [`src/lib/identity.test.ts`](../../src/lib/identity.test.ts) | local evidence |
| folio-006 | First owner and session lifecycle | F06 | [`src/lib/auth.ts`](../../src/lib/auth.ts), [`src/lib/cookies.ts`](../../src/lib/cookies.ts) | [`tests/identity.mjs`](../../tests/identity.mjs), [`src/lib/identity.test.ts`](../../src/lib/identity.test.ts) | local evidence |
| folio-007 | Team roles and last-admin safety | F07 | [`src/lib/team.ts`](../../src/lib/team.ts), [`src/lib/admin.ts`](../../src/lib/admin.ts) | [`tests/identity.mjs`](../../tests/identity.mjs), [`src/lib/identity.test.ts`](../../src/lib/identity.test.ts) | local evidence |
| folio-008 | API key lifecycle | F08 | [`src/lib/api-keys.ts`](../../src/lib/api-keys.ts), [`src/app/api/api-keys/route.ts`](../../src/app/api/api-keys/route.ts) | [`tests/identity.mjs`](../../tests/identity.mjs), [`src/lib/identity.test.ts`](../../src/lib/identity.test.ts) | local evidence |
| folio-009 | Rollback to a real deployment | F09 | [`src/lib/prompts.ts`](../../src/lib/prompts.ts), [`src/app/api/prompts/[key]/rollback/route.ts`](../../src/app/api/prompts/[key]/rollback/route.ts) | [`tests/registry.mjs`](../../tests/registry.mjs), [`tests/verify.mjs`](../../tests/verify.mjs) | local evidence |
| folio-010 | Named prompts and immutable revisions | F10 | [`src/lib/prompts.ts`](../../src/lib/prompts.ts), [`src/lib/validate.ts`](../../src/lib/validate.ts) | [`tests/registry.mjs`](../../tests/registry.mjs), [`tests/verify.mjs`](../../tests/verify.mjs) | local evidence |
| folio-011 | Independent promotion and conflict protection | F11 | [`src/lib/prompts.ts`](../../src/lib/prompts.ts), [`src/app/api/prompts/[key]/deployments/route.ts`](../../src/app/api/prompts/[key]/deployments/route.ts) | [`tests/registry.mjs`](../../tests/registry.mjs), [`tests/verify.mjs`](../../tests/verify.mjs) | local evidence |
| folio-012 | Side-by-side comparison engine | F12 | [`src/lib/diff.ts`](../../src/lib/diff.ts), [`src/components/diff-view.tsx`](../../src/components/diff-view.tsx) | [`src/lib/diff.test.ts`](../../src/lib/diff.test.ts), [`tests/registry.mjs`](../../tests/registry.mjs) | local evidence |
| folio-013 | Bearer runtime and registry consistency | F13 | [`src/app/api/v1/prompts/[key]/route.ts`](../../src/app/api/v1/prompts/[key]/route.ts), [`src/lib/prompts.ts`](../../src/lib/prompts.ts) | [`tests/registry.mjs`](../../tests/registry.mjs), [`tests/verify.mjs`](../../tests/verify.mjs) | local evidence |
| folio-014 | Login, keys and team screens | F14 | [`src/components/auth-forms.tsx`](../../src/components/auth-forms.tsx), [`src/components/settings-forms.tsx`](../../src/components/settings-forms.tsx) | [`tests/browser/e2e.spec.ts`](../../tests/browser/e2e.spec.ts), [`tests/browser/accessibility.spec.ts`](../../tests/browser/accessibility.spec.ts) | local evidence |
| folio-015 | Reviewable drafts and one-click recovery | F15 | [`src/components/prompt-forms.tsx`](../../src/components/prompt-forms.tsx), [`src/components/deploy-controls.tsx`](../../src/components/deploy-controls.tsx) | [`tests/browser/e2e.spec.ts`](../../tests/browser/e2e.spec.ts), [`tests/browser/accessibility.spec.ts`](../../tests/browser/accessibility.spec.ts) | local evidence |
| folio-016 | Diff viewer and searchable audit | F16 | [`src/components/diff-view.tsx`](../../src/components/diff-view.tsx), [`src/components/comparison.tsx`](../../src/components/comparison.tsx) | [`tests/browser/e2e.spec.ts`](../../tests/browser/e2e.spec.ts), [`tests/browser/accessibility.spec.ts`](../../tests/browser/accessibility.spec.ts) | local evidence |
| folio-017 | Homepage walkthrough and accessible navigation | F17 | [`src/app/page.tsx`](../../src/app/page.tsx), [`src/app/globals.css`](../../src/app/globals.css) | [`tests/browser/e2e.spec.ts`](../../tests/browser/e2e.spec.ts), [`tests/browser/accessibility.spec.ts`](../../tests/browser/accessibility.spec.ts) | local evidence |
| folio-018 | Typed runtime fetch and bounded cache | F18 | [`packages/sdk/src/index.ts`](../../packages/sdk/src/index.ts), [`packages/sdk/package.json`](../../packages/sdk/package.json) | [`packages/sdk/src/index.test.ts`](../../packages/sdk/src/index.test.ts), [`tests/verify.mjs`](../../tests/verify.mjs) | local evidence |
| folio-019 | Installable server consumer | F19 | [`package.json`](../../package.json), [`packages/sdk/package.json`](../../packages/sdk/package.json) | [`packages/sdk/src/index.test.ts`](../../packages/sdk/src/index.test.ts), [`tests/verify.mjs`](../../tests/verify.mjs) | local evidence |
| folio-020 | Production-server harness and backup recovery | F20 | [`package.json`](../../package.json), [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) | [`tests/registry.mjs`](../../tests/registry.mjs), [`tests/verify.mjs`](../../tests/verify.mjs) | local evidence |
| folio-021 | Browser and accessibility regression suite | F21 | [`package.json`](../../package.json), [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) | [`tests/browser/e2e.spec.ts`](../../tests/browser/e2e.spec.ts), [`tests/browser/accessibility.spec.ts`](../../tests/browser/accessibility.spec.ts) | local evidence |
| folio-022 | Main-only CI and SDK promotion | F22 | [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml), [`.github/workflows/publish-sdk.yml`](../../.github/workflows/publish-sdk.yml) | [`scripts/check-release.mjs`](../../scripts/check-release.mjs), [`tests/release.test.mjs`](../../tests/release.test.mjs) | external required |
| folio-023 | Reproducible installation and operator guidance | F23 | [`README.md`](../../README.md), [`package.json`](../../package.json) | [`scripts/check-release.mjs`](../../scripts/check-release.mjs), [`tests/release.test.mjs`](../../tests/release.test.mjs) | local evidence |
| folio-024 | Reference registry availability | F24 | [`README.md`](../../README.md), [`vercel.json`](../../vercel.json) | [`tests/verify.mjs`](../../tests/verify.mjs) | external required |
| folio-025 | Timed Vercel and Neon onboarding | F25 | [`README.md`](../../README.md), [`src/app/page.tsx`](../../src/app/page.tsx) | [`tests/verify.mjs`](../../tests/verify.mjs) | external required |
| folio-026 | SDK publication and release sign-off | F26 | [`packages/sdk/package.json`](../../packages/sdk/package.json), [`package-lock.json`](../../package-lock.json) | [`tests/verify.mjs`](../../tests/verify.mjs) | external required |

## Task cross-reference

Use [the plan](IMPLEMENTATION_PLAN.md) for ordering and acceptance criteria. Inferred work is mapped to its affected features. For results, read [the verification notes](RELEASE_VERIFICATION.md) and [Production readiness](PRODUCTION_READINESS.md).

| Task | Deliverable | Related features |
| --- | --- | --- |
| F01 | Separate build and migration and update the lockfile | folio-001 |
| F02 | Migrate recorded history and add shared write guards | folio-002 |
| F03 | Share caller transactions and paginate audit events | folio-003 |
| F04 | Split liveness and readiness and attach request IDs | folio-004 |
| F05 | Enforce write origin, media type, size and rate limits | folio-005 |
| F06 | Serialize setup and protect login, session and logout | folio-006 |
| F07 | Recheck administrator authority under lock | folio-007 |
| F08 | Issue and revoke keys transactionally | folio-008 |
| F09 | Use environment history for default and explicit rollback | folio-009 |
| F10 | Serialize version creation and expose a single revision | folio-010 |
| F11 | Commit deployment pointer, sequence and audit together | folio-011 |
| F12 | Bound comparison work and support pages | folio-012 |
| F13 | Test real HTTP writes and uncached runtime reads | folio-013 |
| F14 | Refresh identity and protect administrative controls | folio-014 |
| F15 | Preserve drafts and show actual deployment targets | folio-015 |
| F16 | Render paged comparisons and attributed changes | folio-016 |
| F17 | Add a self-contained rollback example and responsive shell | folio-017 |
| F18 | Validate responses, bound caching and provide invalidation | folio-018 |
| F19 | Compile and execute a clean tarball consumer | folio-019 |
| F20 | Exercise fresh, upgraded and restored PostgreSQL databases | folio-020 |
| F21 | Test the complete dashboard against real HTTP and PostgreSQL | folio-021 |
| F22 | Gate SDK publication on the tested main SHA | folio-022 |
| F23 | Document setup, API, caching, backup and promotion | folio-023 |
| F24 | Restore hosting and verify an approved main deployment | folio-024 |
| F25 | Time an authorized fresh provider installation | folio-025 |
| F26 | Promote the verified SDK and check the published artifact | folio-026 |
