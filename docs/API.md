# Folio HTTP API

Use the runtime endpoint from agents. The dashboard manages the registry using a separate session cookie. All examples assume a registry you control.

## Health probes

`GET /api/live` is a static liveness response. `GET /api/health` checks the configured secret, database availability and the migration boundary with a two-second deadline. Healthy responses return 200 and `{ "ok": true, "service": "folio" }`. Unavailable dependencies return 503 with `ok` set to false. Neither probe needs credentials.

## Runtime fetch

```sh
curl --fail-with-body --silent --show-error \
  --header "Authorization: Bearer $FOLIO_API_KEY" \
  "$FOLIO_URL/api/v1/prompts/my-prompt?env=production"
```

```json
{ "key": "my-prompt", "env": "production", "version": 3, "content": "Answer briefly." }
```

Omitting `env` selects `production`. A prompt key starts with a lowercase ASCII letter and contains up to 64 lowercase ASCII letters, digits and hyphens in total. The available environments are `development`, `staging` and `production`. Each environment points to one version independently. Missing deployments return 404. A missing or revoked key returns 401. A dashboard cookie alone cannot authorize this endpoint.

Responses use `Cache-Control: private, no-store`. The [TypeScript SDK](../packages/sdk/README.md) separately caches successful reads in the calling process for 60 seconds by default. Set `cacheTtlMs: 0` for immediate visibility of changes and revocations.

## Dashboard sessions

Send request bodies as UTF-8 JSON with `Content-Type: application/json`. Browser writes must originate from the registry. Login and initial setup return an HTTP-only `folio_session` cookie with a 14-day lifetime and SameSite=Lax. Production cookies require HTTPS. Avoid exposing the setup form to untrusted visitors before the first administrator is created.

| Method and path | Access | Request and response |
| --- | --- | --- |
| POST /api/auth/setup | Empty registry | Send `{ name, email, password }`. Creates the first admin, returns 201 and `{ user }`. Repetition returns 409. |
| POST /api/auth/login | Public | Send `{ email, password }`. Returns `{ user }`. |
| GET /api/auth/me | Session | Returns `{ user }` with id, email, name and role. |
| POST /api/auth/logout | Current browser | Revokes the session and expires the cookie. |
| GET /api/users | Session | Returns `{ users }`. |
| POST /api/users | Admin | Send `{ name, email, password, role }`. Role defaults to `member` or may be `admin`. Returns 201 and `{ user }`. |
| DELETE /api/users/{id} | Admin | Removes another teammate and their sessions and keys. The last admin is protected. |
| GET /api/api-keys | Admin | Returns `{ keys }` with names, prefixes and lifecycle timestamps. |
| POST /api/api-keys | Admin | Send `{ name }`. Returns 201 and `{ key }`. Save `key.secret` immediately. It is returned once. |
| DELETE /api/api-keys/{id} | Admin | Revokes a key. Repeating the request is safe. |

## Prompt management

All operations in this table require an admin or member session. The runtime bearer key cannot make these writes. Prompt versions are immutable. Content accepts 1–200,000 characters, and new version messages must contain 1–500 characters after trimming.

| Method and path | Request and response |
| --- | --- |
| GET /api/prompts | Returns `{ prompts }` in key order. |
| POST /api/prompts | Send `{ key, name, description? }`. Returns 201 and `{ prompt }`. Duplicate keys return 409. |
| GET /api/prompts/{key}/versions | Returns `{ versions }` newest first, including content, version, message, author ID, author email and timestamp. Removed authors may have null IDs and emails. |
| GET /api/prompts/{key}/versions/{version} | Returns one `{ version }` object. |
| POST /api/prompts/{key}/versions | Send `{ content, message, expectedVersion? }`. Returns 201 and `{ version }`. |
| GET /api/prompts/{key}/diff?from=1&to=2&page=1 | Returns line changes, source and target numbers, total line and change counts. An optional one-based page selects 150 rows at a time. When `coarse` is true, the changed region is shown as a replacement to bound computation. |
| GET /api/prompts/{key}/deployments | Returns `{ deployments, history }` with current pointers and the latest 100 deployments and rollbacks for the prompt, newest first. |
| POST /api/prompts/{key}/deployments | Send `{ env, version, message?, expectedVersion?, expectedRevision? }`. Returns 201 and `{ deployment }`. |
| POST /api/prompts/{key}/rollback | Send `{ env, version?, message?, expectedVersion?, expectedRevision? }`. Returns `{ deployment }`. |
| GET /api/audit?prompt=my-prompt&offset=0 | Returns `{ events }` with actor, action, timestamp and before/after metadata. Both query fields are optional. Pages contain up to 100 events. |

### Coordinating multiple editors

Use `expectedVersion` when saving a new version to specify the latest version visible to the editor. For deployments and rollbacks it refers to the version currently deployed to the selected environment. In both cases zero means there is no current version.

For a deployment change, also send `expectedRevision` copied from the current deployment's opaque `revision` field, or null for a new environment. This detects an intervening change even if a teammate has already switched back to the same version. The fields are optional for compatibility. A mismatch returns 409 without making a change. Reload and review the live state before retrying.

This request deploys version 1 to production for the first time.

```json
{ "env": "production", "version": 1, "expectedVersion": 0, "expectedRevision": null }
```

A deployment response contains `id`, `env`, `versionId`, `version`, `previousVersion`, `revision` and `createdAt`. The deployment note defaults to the target version's commit message. The pointer, deployment history and audit event change together.

If production moves directly from v1 to v3, posting `{"env":"production"}` to rollback restores v1 even if staging runs v2. Supplying an explicit version restores that saved version of the same prompt. A subsequent default rollback returns to the deployment that the last change replaced. When there is no known previous deployment, send an explicit target. Requests for the already active version return 400.

## Error handling

Handled errors use `{ "error": "..." }`. Include the `x-request-id` response header in an incident report. Never include prompts, passwords, keys or cookies.

| Status | Meaning |
| --- | --- |
| 400 | Check the payload, version, environment or transition. |
| 401 | An appropriate session or API key is missing, expired or invalid. |
| 403 | Origin or role cannot perform this action. |
| 404 | Requested resource or environment deployment does not exist. |
| 409 | Reload state after competing edits, repeated setup or a uniqueness conflict. |
| 413 / 415 | JSON body exceeds 1,250,000 bytes or the media type is unsupported. |
| 429 | Respect the Retry-After response header before retrying. |
| 500 / 503 | Inspect service readiness and logs before retrying a write. |
