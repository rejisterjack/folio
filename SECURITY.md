# Folio security policy

[Submit a private vulnerability report](https://github.com/rejisterjack/folio/security/advisories/new) to the maintainers. Keep the details out of public issues and pull requests while the problem is under review.

## When to report privately

A key can read another registry’s prompts, or a read-only user can change deployed revisions. These are examples of potential security issues. If you are uncertain about the impact, use the private channel.

## What to include

- The affected version or commit, operating environment and relevant settings.
- What access you already had, what you expected and what happened.
- Minimal steps using synthetic data on a system you control, plus any known mitigation.

Exclude production prompts, workspace data, database URLs, session cookies and API keys. If a real credential was exposed, revoke or rotate it and remove the sensitive material from any shared logs.

## Safe operation

Use fictional prompts and dedicated development keys. Keep the first administrator setup private and rotate exposed keys before sharing a trace.

For ordinary defects, use the [support guide](SUPPORT.md). Include the affected release even when you tested the latest commit, so maintainers can assess which versions need attention.
