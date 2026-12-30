# Getting help with Folio

Start with the [setup guide](README.md#start-a-registry). [HTTP API](docs/API.md) · [Operations](docs/OPERATIONS.md)

## Choose a channel

| Situation | Where to go |
| --- | --- |
| Setup question | Search [open and closed issues](https://github.com/rejisterjack/folio/issues?q=is%3Aissue) or [ask a question](https://github.com/rejisterjack/folio/issues/new?template=question.yml). |
| Missing instructions | [Report a documentation issue](https://github.com/rejisterjack/folio/issues/new?template=documentation.yml) with the affected page and step. |
| Reproducible failure | [File a bug report](https://github.com/rejisterjack/folio/issues/new?template=bug_report.yml) with a version and a small example. |
| Missing behavior | [Request a feature](https://github.com/rejisterjack/folio/issues/new?template=feature_request.yml) and explain how to test it. |
| Possible security issue | [Report it privately](https://github.com/rejisterjack/folio/security/advisories/new). See the [security policy](SECURITY.md). |

## Prepare an example

Give the initial revision, environment, SDK version and cache settings. Show which revision you expected to fetch after promotion or rollback.

Use separate test data. Remove production prompts, workspace data, database URLs, session cookies and API keys. Review screenshots, terminal history and file names before posting.

The [verification record](docs/status/RELEASE_VERIFICATION.md) distinguishes local checks from hosted services. For a self-hosted outage, check the installed revision and deployment logs with your operator before sharing a sanitized reproduction.
