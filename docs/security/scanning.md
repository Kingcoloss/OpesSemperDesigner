# Automated code and security scanning

Status date: 2026-12-19. All tools below are free for a public repository. Reports go to the **Security** tab
(code scanning) or to pull requests. Nothing here is a certification; it is evidence for the self-assessed GRC mapping
(project rules 16, 18, 24, 30).

## What runs

| Tool                                         | What it checks                                                                | Where it is configured                                | When                                |
| -------------------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------- | ----------------------------------- |
| CodeQL (GitHub code scanning, default setup) | Code vulnerabilities in TypeScript/JavaScript and in GitHub Actions workflows | Repository settings (default setup, no workflow file) | PR, push to `main`, weekly          |
| OSV-Scanner                                  | Known-vulnerable dependencies in `bun.lock` (OSV database)                    | `.github/workflows/osv-scanner.yml`                   | PR, push to `main`, weekly          |
| OpenSSF Scorecard                            | Supply-chain practices (pinning, branch protection, token permissions)        | `.github/workflows/scorecard.yml`                     | Push to `main`, weekly, rule change |
| Dependabot version updates                   | Outdated npm-registry packages (Bun) and pinned GitHub Actions                | `.github/dependabot.yml`                              | Weekly                              |
| Existing CI                                  | `bun audit`, gitleaks secret scan                                             | `.github/workflows/ci.yml`                            | PR, push to `main`                  |
| GitHub secret scanning + push protection     | Provider-format secrets in pushed commits                                     | Repository settings (already on, checked 2026-12-19)  | Every push                          |

Choices:

- CodeQL uses the **default setup** that the owner already enabled (languages `javascript-typescript` and `actions`,
  default query suite). A second advanced-setup workflow would conflict with it, so none is added. If query packs or a
  custom build are ever needed, switch to an advanced workflow and turn the default setup off first.
- Semgrep CE is not added: for a small TypeScript codebase it would mostly repeat CodeQL, and it needs an extra install
  step. Revisit when the M3 scanner and provider adapters exist.
- OSV-Scanner overlaps `bun audit` on purpose (different databases, SARIF in the Security tab). It is not a required
  check yet; make it required only after a few clean runs.
- Third-party actions are pinned by commit SHA with a version comment. Dependabot keeps the pins current.
- None of the new jobs reads a secret. Scorecard uses `id-token: write` only to publish results for the badge.

## Owner-only repository settings

These cannot be set from a pull request. Settings, then **Advanced Security** (or **Code security**):

1. **Dependabot alerts**: turn on (could not be verified by Claude; the API path is blocked from the agent).
2. **Dependabot security updates**: turn on (reported `disabled` on 2026-12-19).
3. Already on, no action: secret scanning, push protection, CodeQL default setup, private vulnerability reporting.
4. Optional: **Validity checks** for secret scanning and **non-provider patterns** (both `disabled` on 2026-12-19).
5. Optional, after one clean Scorecard run: add `analysis` and `scan` to the required checks on `main`.

## GRC evidence (for the M2 checkpoint report)

No milestone closes with this change, so no separate report is produced (rule 37). Add these rows to the M2 report.

| Control (rule)                                  | Status      | Evidence                                                                                 |
| ----------------------------------------------- | ----------- | ---------------------------------------------------------------------------------------- |
| Static analysis in CI (16, NIST SSDF PW.7)      | In progress | CodeQL default setup (settings); first result visible after the first run                |
| Dependency vulnerability scan (16, SSDF PW.4)   | In progress | `osv-scanner.yml` plus `bun audit` in `ci.yml`; CI run link after merge                  |
| Supply-chain hygiene score (24)                 | In progress | `scorecard.yml`; score published on the OpenSSF API after the first run                  |
| Dependency update process (24, SSDF PS.3, RV.1) | In progress | `dependabot.yml`; becomes Implemented when the owner enables alerts and security updates |
| Secret scanning (16, 21)                        | Implemented | Settings checked 2026-12-19 plus gitleaks job in `ci.yml`                                |

"In progress" turns into "Verified" once a CI run link or a Security-tab result exists. Without that link, report it as a gap.
