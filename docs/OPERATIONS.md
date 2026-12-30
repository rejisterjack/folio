# Operating Folio

## Install or upgrade

Use Node 24 and PostgreSQL 16. Provide the runtime and migration connections to **the same database**. With Neon, use the pooled endpoint for `DATABASE_URL` and a direct endpoint for `DIRECT_URL`. Use TLS for remote connections. The migration role needs schema privileges. Give the runtime role access to the application tables and sequences. Keep database URLs and secrets out of logs and version control.

1. Use an empty database for a new installation. For an upgrade, suspend writes, take a recoverable backup and test the migration against a copy first. Check that an existing registry has a known admin. An installation with users but no admins cannot use setup again. Verify ownership offline before a DBA assigns an admin role, and record that manual operation.
2. Configure a unique random `AUTH_SECRET` (generate with `openssl rand -base64 32`). Preserve the same value across instances and restarts. For a reverse proxy set `FOLIO_ORIGIN` to the canonical external origin including scheme and port. Restrict accepted hosts at the edge and terminate TLS. Production cookies are Secure.
3. Run `npm ci`, `npm run db:migrate` and `npx prisma db verify --strict`. Inspect the resulting marker. The history migration imports recorded deployment transitions. An older registry may have incomplete audit data. If no reliable predecessor exists, review saved content and select a target explicitly.
4. For a standalone server use `npm run build` and `npm start`. Vercel uses `vercel.json` to migrate and then build. The Git filter requires a main branch build with branch metadata. Ensure only one migration runner targets a database at a time. The Vercel integration can start independently of GitHub Actions. Hold public traffic until both checks and smoke tests pass.
5. Gate the new registry at the network or hosting layer until the designated owner completes `/setup`. The first successful request wins. Check that setup is closed, sign out, sign in, and create a second trusted admin for recovery. All members can edit and deploy to production. Limit membership accordingly.

New versions require a nonempty change message. Update custom writers before upgrading. For stale-write protection provide both version and revision preconditions as described in the [API](API.md). Legacy callers that omit preconditions can still supersede another editor's deployment.

## Repeatable release checks

Run from a clean checkout. This example creates an isolated local database with disposable credentials. Use a free loopback port. Run in a dedicated shell so the test variables never replace your application environment. Docker must be running.

```sh
set -eu
export FOLIO_TEST_CONTAINER="folio-check-$$"
docker run -d --rm --name "$FOLIO_TEST_CONTAINER" -p 127.0.0.1:55432:5432 \
  -e POSTGRES_USER=folio -e POSTGRES_PASSWORD=folio -e POSTGRES_DB=folio postgres:16-alpine
trap 'docker stop "$FOLIO_TEST_CONTAINER" >/dev/null' EXIT
until docker exec "$FOLIO_TEST_CONTAINER" pg_isready -U folio -h 127.0.0.1; do sleep 1; done
export FOLIO_TEST_DATABASE_URL=postgresql://folio:folio@127.0.0.1:55432/folio
export DATABASE_URL="$FOLIO_TEST_DATABASE_URL" DIRECT_URL="$FOLIO_TEST_DATABASE_URL"
export AUTH_SECRET="$(openssl rand -hex 32)" NEXT_TELEMETRY_DISABLED=1
npm ci
git diff --exit-code -- src/prisma
npm audit
npm audit --omit=dev
npm run db:migrate
npx prisma db verify --strict
npm run lint
npm run typecheck
npm test
npm run sdk:build
npm run build
npx playwright install chromium
npm run test:release
node scripts/check-release.mjs
```

On Linux CI install Chromium with `npx playwright install --with-deps chromium`. The release harness needs a loopback PostgreSQL role named `folio` with permission to create databases, a database named `folio`, and either a matching Docker container or compatible local PostgreSQL client utilities. The harness creates randomly named databases, starts production servers on ephemeral loopback ports and drops its own test databases in a finalizer. Never use a tunnel to a shared database. A killed process may leave temporary data. Dispose of the dedicated test instance after use.

For focused reruns use `npm run test:integration`, `npm run test:recovery`, `npm run test:e2e` or `npm run test:accessibility` after building both packages. A forced audit failure and a temporary schema outage in disposable databases intentionally produce an HTTP 500 and 503. Judge results by assertions and exit codes.

## Monitoring and access

- Probe `/api/live` for HTTP service and `/api/health` for readiness. Readiness checks the secret, database, admin lock and history table with a two-second response deadline. Use strict schema verification for the full contract. A cold database can temporarily fail readiness.
- Alert on persistent 503s, rising 5xx or 429 rates, unexpected login failures and runtime-fetch latency. Match `x-request-id` to handled API logs containing status and duration. Inspect provider connectivity and database limits before retrying writes. Check audit history for an already committed change. Do not log bodies, credentials or connection strings.
- Login and setup share one-minute limits of 10 per email and 60 per source. Self-hosted deployments share one anonymous source budget. Session-authenticated writes through the role guard allow 120 per actor per minute. Limit runtime traffic and set request deadlines at the proxy too.
- Sessions last 14 days. Revoke an exposed key in Settings, replace it on each server and discard old SDK clients. A previously cached read can survive revocation until expiry. Rotating `AUTH_SECRET` invalidates all existing sessions and key hashes. Plan a coordinated reissue, then revoke obsolete keys. Removing a user also removes their keys and sessions.
- Audit events include actor email and change metadata. Restrict database and backup access. Apply your retention policy to prompts, audit data and copies. Avoid secrets in prompt text and change notes.

## Recovery and rollback

Use managed point-in-time recovery or encrypted backups on a schedule matching the installation's loss tolerance. Preserve the application commit, migration marker and signing secret separately. To rehearse with PostgreSQL utilities, use a protected destination and a **new empty** restore database with no client traffic.

```sh
umask 077
pg_dump --format=custom --no-owner --no-privileges --file="$BACKUP_FILE" "$DIRECT_URL"
pg_restore --exit-on-error --no-owner --no-privileges --dbname="$EMPTY_RESTORE_URL" "$BACKUP_FILE"
DIRECT_URL="$EMPTY_RESTORE_URL" DATABASE_URL="$EMPTY_RESTORE_URL" npx prisma db verify --strict
```

Use compatible client tools and the contract matching the backup. Restore grants separately. Run the matching server privately, verify probes, login, versions, all environment pointers, audit and a known runtime read. Review post-backup revocations before resuming traffic. Restoring an old database can revive credentials. Revoke them or rotate secrets first. Retain the original database until the cutover has been checked.

For a prompt regression use the environment's rollback button, or select a reviewed earlier version and restore it. Verify via an uncached request and the audit log. For an application regression pause writes and use a compatible previous build. Older builds do not maintain deployment history. Avoid mixed writers. If the schema is incompatible, restore to a separate database and reconcile later writes before switching connections. Avoid destructive down-migrations.

## Production approval

1. Confirm a reviewed commit on main, successful CI for that SHA, the correct Vercel project, active hosting and a recoverable database. Check that the clone button creates a fresh registry from main. Time the path to a usable first admin with Neon credentials ready and record whether it takes under five minutes.
2. Check the homepage, sign-in, protected dashboard redirect and both probes over HTTPS. In a dedicated verification registry run the two-environment example in the [README](../README.md). Confirm diff, rollback, audit, a revoked key returning 401, member restrictions and session expiry or logout.
3. For an SDK release verify a new version in both manifests and use an exact main commit subject such as `release: sdk-v0.2.0`. The reusable workflow needs the repository's npm publishing credential in `NPM_TOKEN`. It checks the SHA and any existing tag, builds and publishes after CI. No tag is moved. Confirm registry metadata, install that exact version in a fresh consumer and repeat the uncached runtime smoke test. Avoid reusing a published version.
4. Record SHA, timestamps, rollout decision, monitoring owner and rollback point. Keep the release on hold for failed probes, schema drift, unexpected permissions or incorrect served content.
