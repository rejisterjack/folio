# Folio release checklist

**Hold public release.** Local run on macOS arm64, 30 December 2026. Tested commit `8ef338a4584cb1afc59f77efec6912f290769a42`.

## Local evidence

- [x] Run the local all-mode suite at the recorded revision and check all 17 step results.
- [x] Compare registry reads across two servers during ten promotions, restore the database snapshot and consume the packed client from an independent project.
- [x] Record local measurements and link the feature and task evidence.

## Before promotion

- [ ] Run `scripts/verify-release.sh all` from the repository root at the intended commit. The runner uses committed sources. Check the printed result location, confirm the commit, require a zero exit and inspect each step for skipped cases. Keep raw logs private and redact credentials before sharing evidence.
- [ ] Require 85% line coverage overall, 95% for critical modules and 90% branch coverage. Review uncovered error and recovery paths separately.
- [ ] Complete the [performance exercise](PERFORMANCE_REPORT.md) and supported-platform matrix. Record manual accessibility and device results for any user interface.
- [ ] Review every outstanding [feature gate](FEATURE_TEST_MATRIX.md). Confirm dependency and secret checks, restricted permissions and log redaction.
- [ ] Rehearse recovery with synthetic data. Restore the registry dump into a separate database. Compare version IDs, deployment pointers, owner access, API keys and audit sequence before switching traffic.

## Hosted acceptance

- [ ] The homepage returned HTTP 402 with DEPLOYMENT_DISABLED. Verify the project restriction with the hosting provider before promotion.
- [ ] Time a fresh Vercel and Neon install against the five-minute objective. Verify API key revocation, independent environment pointers and rollback with the published npm SDK.
- [ ] Confirm the approved commit, migration state and artifact hashes against protected CI evidence. Verify public TLS, expected response bodies, unauthenticated rejection and a reversible synthetic journey.
- [ ] Trigger an alert in the test environment and verify receipt and ownership. Record dashboard links, previous deployment ID, backup time and measured recovery time.
- [ ] Require release-owner approval before switching traffic. Monitor errors, latency and integrity against baseline. Roll back on new authorization failures, missing writes or sustained service objective breaches. Repeat smoke tests after rollback.

## Sign-off record

Record the release owner, timestamp, reviewed SHA, build URL, artifact digests, rollback target, probe results and decision. Keep the gate closed while any required evidence is missing.

[Production readiness](PRODUCTION_READINESS.md)
