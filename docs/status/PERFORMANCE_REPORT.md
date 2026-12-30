# Folio performance report

Local run on macOS arm64, 30 December 2026. Tested commit `8ef338a4584cb1afc59f77efec6912f290769a42`.

Ten promotions with 21 cross-process snapshot reads.

The combined promotion and read sequence took 186 ms in performance mode and 354 ms during the release tests. Process startup and provider provisioning are outside this measurement.

## Repeat and extend

Run `scripts/verify-release.sh performance` from a clean checkout. Archive the machine details and raw output. Repeat three times on an otherwise idle host using the same inputs and a known good revision. These local measurements include shared-machine effects. They do not establish production capacity.

## Sustained workload still required

Publish distinct revisions through two processes while readers pin an environment. Rotate API keys, interrupt one promotion and recover the previous pointer. Count conflicts, stale responses and incomplete audit records. Every returned revision must exist.

Use disposable data. Record a cold baseline, warm up for five minutes and run for 60 minutes at the expected peak rate. Then ramp to twice that rate in a controlled environment and drain. Capture throughput, error counts, p50, p95 and p99 latency, CPU, memory and queue depth where applicable every minute. Compare steady state and recovery with the baseline. Stop on an integrity failure, growing backlog that fails to drain or a breached service objective. Record the workload, threshold, decision and raw trace for each supported platform.

[Release checklist](RELEASE_CHECKLIST.md) · [Production readiness](PRODUCTION_READINESS.md)
