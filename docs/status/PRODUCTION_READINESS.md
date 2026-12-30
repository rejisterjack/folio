# Folio production readiness

**Local suite passed. Public release on hold.** Local run on macOS arm64, 30 December 2026. Tested commit `8ef338a4584cb1afc59f77efec6912f290769a42`.

The homepage returned HTTP 402 with DEPLOYMENT_DISABLED. Verify the project restriction with the hosting provider before promotion.

[Feature matrix](FEATURE_TEST_MATRIX.md) · [Performance](PERFORMANCE_REPORT.md) · [Release checklist](RELEASE_CHECKLIST.md) · [Machine-readable evidence](release-readiness.json)

## Scope

The matrix covers 26 historical features and 26 implementation tasks. 22 rows have local evidence, 0 need additional review and 4 need external verification.

26 Node unit checks, two PostgreSQL tests, two browser journeys and the registry, recovery, SDK and accessibility suites. The fixture makes 10 promotions and 21 reads across two processes.

## Reproduce locally

Node 24, npm, Docker with PostgreSQL 16 and Playwright Chromium. Install Git, Bash, Python 3 and actionlint. Ensure the required loopback ports are free and provision disposable services only.

Run `scripts/verify-release.sh all` from the repository root at the intended commit. The runner uses committed sources. Check the printed result location, confirm the commit, require a zero exit and inspect each step for skipped cases. Keep raw logs private and redact credentials before sharing evidence.

Run `python3 scripts/check-release-evidence.py` to check references and summary counts. The workflow runs this consistency check after checkout. It does not retest the product or authorize publication.

Use `quick` for rapid feedback, `full` for integration, `release` for packaging or publication checks, `performance` for measurements and `all` for the combined run. See [`scripts/verify-release.sh`](../../scripts/verify-release.sh) for the exact selection. Keep toolchain caches separate from test data and avoid overlapping runs sharing fixed ports.

## Recorded results

Lines 91.77%. Branches 82.11%. c8 unit and in-process integration with the release harness. Separate server processes are outside this measurement.

Full coverage targets, the 60-minute workload and the complete platform matrix remain unproven. Timings below are individual step durations. Zero seconds can mean a sub-second command.

| Step | Seconds | Exit |
| --- | --- | --- |
| `prerequisites` | 1 | 0 |
| `database` | 3 | 0 |
| `install` | 138 | 0 |
| `contract` | 0 | 0 |
| `declarations` | 0 | 0 |
| `migrate` | 11 | 0 |
| `schema` | 9 | 0 |
| `lint` | 22 | 0 |
| `types` | 38 | 0 |
| `tests` | 2 | 0 |
| `sdk` | 6 | 0 |
| `build` | 31 | 0 |
| `release-tests` | 101 | 0 |
| `audit` | 2 | 0 |
| `metadata` | 0 | 0 |
| `package` | 0 | 0 |
| `performance` | 18 | 0 |

## External checks

| UTC | Read-only GET | HTTP | Provider response |
| --- | --- | --- | --- |
| 2026-12-30T13:21:58+00:00 | https://folio.rejisterjack.com/ | 402 | x-vercel-error: DEPLOYMENT_DISABLED |

Time a fresh Vercel and Neon install against the five-minute objective. Verify API key revocation, independent environment pointers and rollback with the published npm SDK.

## Recovery

Restore the registry dump into a separate database. Compare version IDs, deployment pointers, owner access, API keys and audit sequence before switching traffic.

For earlier results and environment-specific limits see [release verification](RELEASE_VERIFICATION.md). The read-only checks above reflect the last observed public deployment. No publication, migration of live data or release approval follows from a local run.
