# Contributing to Folio

Start with a [bug](https://github.com/rejisterjack/folio/issues/new?template=bug_report.yml), [feature proposal](https://github.com/rejisterjack/folio/issues/new?template=feature_request.yml) or [documentation correction](https://github.com/rejisterjack/folio/issues/new?template=documentation.yml). Small fixes can go straight to a pull request. For a public interface or storage change, discuss the compatibility plan first.

Read the [code of conduct](CODE_OF_CONDUCT.md). Send suspected vulnerabilities through the [private channel](https://github.com/rejisterjack/folio/security/advisories/new).

## Find the right code

| Path | Responsibility |
| --- | --- |
| [`src/app`](src/app) | Editor, accounts and routes |
| [`src/lib`](src/lib) | Version and access rules |
| [`packages/sdk`](packages/sdk) | Server SDK |
| [`migrations`](migrations) | Database changes |
| [`tests`](tests) | Browser and recovery checks |

[HTTP API](docs/API.md) · [Operations](docs/OPERATIONS.md)

## Work locally

Fork the repository, clone your fork and create a topic branch from the current `dev` branch. Use `git fetch upstream dev` after adding `https://github.com/rejisterjack/folio.git` as the upstream remote. Keep generated builds, real data and credentials out of the diff.

Node 24, npm and PostgreSQL 16. Follow the [registry setup](README.md#start-a-registry) with a disposable database before integration tests.

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run sdk:build
npm run build
```

See the [verification guide](docs/status/RELEASE_VERIFICATION.md) for integration prerequisites and additional checks. For documentation changes, run the edited examples with synthetic inputs and follow the changed links.

## Test the change

Deploy different revisions to two environments, roll one back and verify both through an SDK consumer. Include a stale-cache or denied-access case when relevant.

## Submit for review

1. Run `git diff --check` and inspect the staged files with `git diff --cached`.
2. Open a focused pull request against `dev`. Include the previous behavior, the new result and the commands you ran. State which checks still need another environment.
3. Explain how existing users can upgrade and roll back changes to configuration, data or public interfaces. Update the [changelog](CHANGELOG.md) for user-visible behavior.

Keep changes under the existing project license, [MIT](LICENSE). Maintainers handle promotion to `main` and publication.
