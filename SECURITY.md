# Security policy

## Scope

OpesSemperDesigner is local-only: no hosted service, no telemetry, bring-your-own-key. It contains agent instructions
(`skills/`), and later a scanner, a design-contract validator and provider adapters. Security reports are welcome for:

- Skill or reference content that can be abused for prompt injection, or that makes an agent run commands, write outside
  the project, call the network or publish without the user's approval.
- Code that handles untrusted input: files being scanned, DESIGN.md, model output, provider responses.
- Secrets, tokens or personal data in the repository, logs or fixtures.
- Supply-chain issues: dependencies, CI workflows, release artefacts.

Design opinions, taste disagreements and false positives from the tell catalogue are not security issues. Open a normal issue.

## Supported versions

The project is at `0.y.z`. Only the latest release on `main` receives security fixes.

## Reporting a vulnerability

Please do not open a public issue for a vulnerability.

1. Use GitHub private vulnerability reporting: the **Security** tab of the repository, then **Report a vulnerability**
   (<https://github.com/Kingcoloss/OpesSemperDesigner/security/advisories/new>).
2. Include the affected version or commit, steps to reproduce, impact, and any suggested fix. Do not include real API
   keys, tokens or personal data in the report.

If the link above reports that private reporting is unavailable, open a public issue titled "Security contact request"
with no technical detail, and the maintainer will arrange a private channel.

## What to expect

This is a volunteer project with a single maintainer, so these are targets, not guarantees.

| Step                                                                      | Target                                                                             |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Acknowledge the report                                                    | within 7 days                                                                      |
| First assessment and severity (P0 to P3, see `docs/planning/severity.md`) | within 14 days                                                                     |
| Fix or published advisory                                                 | P0 as soon as possible; P1 before the next release; P2 and P3 in a later milestone |
| Coordinated disclosure                                                    | agreed with the reporter, default 90 days after the report                         |

Reporters are credited in the advisory and `CHANGELOG.md` unless they ask not to be.

## Handling a report

The maintainer keeps the report private, reproduces the issue, fixes it through a normal reviewed pull request with a
regression test, then publishes an advisory and a release. A leaked secret is revoked first and cleaned up after.
Incidents are logged with the severity above.
