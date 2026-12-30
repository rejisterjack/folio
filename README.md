# Folio

Version prompts, compare edits and roll back production without rebuilding your agent.

[Get started](#start-a-registry) · [Contribute](CONTRIBUTING.md) · [Get help](SUPPORT.md) · [Changelog](CHANGELOG.md) · [Security](SECURITY.md)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/rejisterjack/folio&env=DATABASE_URL,DIRECT_URL,AUTH_SECRET&project-name=folio&repository-name=folio)

```ts
const instructions = await folio.get("support-reply", { env: "production" });
```

The [dashboard and REST API](docs/API.md) run together in Next.js with PostgreSQL. The [TypeScript SDK](packages/sdk/README.md) is a separate server-side ESM client. Each installation is a single shared registry.

## Start a registry

**Vercel and Neon** — Use the deploy button with a dedicated database and Node 24. Supply the pooled `DATABASE_URL`, unpooled `DIRECT_URL` and a fresh `AUTH_SECRET` from `openssl rand -base64 32`. Keep access private until you claim the first admin account at `/setup`. The build applies migrations to the configured database. Use a fresh database for a new installation. See [operations](docs/OPERATIONS.md) before upgrading.

**Local development** — Use Node 24, npm and a database you control on PostgreSQL 16.

```sh
cp .env.example .env
# Fill in both connection URLs and AUTH_SECRET before continuing.
npm ci
npm run db:migrate
npx prisma db verify --strict
npm run dev
```

Open [setup](http://localhost:3000/setup) and create your admin account. In **Prompts**, create `support-reply`. Save two revisions with change messages. Compare them and deploy v1 to production and v2 to staging. Promote v2 to production, then use **Roll back to v1**. Check **Audit** for the operator, timestamp and version transition.

Admins manage teammates and issue keys under Settings. Members can edit and deploy prompts in all environments. Save a new key immediately. Folio only shows the full secret once.

## Fetch from a server

Install the [published package](https://www.npmjs.com/package/@rejisterjack/folio) with `npm install @rejisterjack/folio`. To exercise this checkout before publication, use `npm run sdk:build` and `npm pack -w @rejisterjack/folio`, then install the resulting tarball in your consumer.

```ts
import { Folio } from "@rejisterjack/folio";

const folio = new Folio({
  baseUrl: process.env.FOLIO_URL!,
  apiKey: process.env.FOLIO_API_KEY!,
});

const production = await folio.get("support-reply");
const { content, version, env } = await folio.getPrompt("support-reply", { env: "staging" });
```

Keep the key off the browser. The default environment is `production`. Other values are `development` and `staging`. The SDK reuses successful reads for 60 seconds per prompt and environment in each client. Set `cacheTtlMs: 0` for immediate visibility of deployments and revocations.

For any HTTP client, a successful response contains `key`, `env`, `version` and `content`.

```sh
curl --fail-with-body --silent --show-error \
  -H "Authorization: Bearer $FOLIO_API_KEY" \
  "$FOLIO_URL/api/v1/prompts/support-reply?env=production"
```

## Development and releases

Run `npm run lint`, `npm run typecheck`, `npm test`, `npm run sdk:build` and `npm run build`. The local build leaves the database untouched. [Full verification](docs/OPERATIONS.md#repeatable-release-checks) adds real PostgreSQL, an installed SDK consumer, Chromium, accessibility checks and restore testing.

Pushes to `main` start CI. The Vercel Git build filter accepts main only. SDK publication requires the matching release subject and successful CI on the same commit. See the [release record](docs/status/RELEASE_VERIFICATION.md) for what has actually been checked. The [reference instance](https://folio.rejisterjack.com) requires private access when available. Use your own registry for your agents.

## Community

[Report a bug](https://github.com/rejisterjack/folio/issues/new?template=bug_report.yml) · [Request a feature](https://github.com/rejisterjack/folio/issues/new?template=feature_request.yml) · [Improve the docs](https://github.com/rejisterjack/folio/issues/new?template=documentation.yml)

Read the [contribution guide](CONTRIBUTING.md) and [code of conduct](CODE_OF_CONDUCT.md). For sensitive findings, [report privately](https://github.com/rejisterjack/folio/security/advisories/new).

[Release verification](docs/status/RELEASE_VERIFICATION.md) · [Project status](docs/status/PROJECT_STATUS_REPORT.md) · [MIT](LICENSE)
