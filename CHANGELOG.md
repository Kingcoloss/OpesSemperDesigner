# Changelog

All notable changes to this project are documented here.
Format: [Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/); versions follow [SemVer 2.0.0](https://semver.org/).

## [Unreleased]

### Added

- M0 foundation: milestones, project plan and P0-P3 severity definition in `docs/planning/`.
- Clean Architecture source layout (`domain`, `application`, `adapters`, `infrastructure`) with an architecture dependency test (ADR-0001).
- Severity module (`src/domain/severity.ts`), `ModelProvider` port, recorded provider and shared adapter contract tests.
- Toolchain: Bun, Biome, strict TypeScript, Node smoke test of the build; CI with lint, format, type check, tests, dependency audit and secret scan.
- GRC checkpoint report for M0 in `docs/grc/reports/`.
- M1 skill core: canonical `skills/anti-slop-design/SKILL.md` (Agent Skills format) with `references/tells.md` (58 severity-ranked tells) and `references/directions.md` (brief, axes, ten named directions).
- `tests/skill/skill.test.ts`: frontmatter, size budget, link and catalogue structure checks; ADR-0002 (layout and budget); `docs/skill/sources.md` (licence check).
- `SECURITY.md`: scope, private reporting route, response targets.
- `.github/CODEOWNERS`: maintainer owns every path (makes the branch-protection code owner review effective).
- `biome.json`: `skills/**/*.md` excluded from the formatter so tables are not padded (smaller token cost for agents).
- GRC checkpoint report for M1 in `docs/grc/reports/`.
- Free security scanning: OSV-Scanner and OpenSSF Scorecard workflows, Dependabot version updates (Bun and GitHub Actions), and `docs/security/scanning.md` (tools, owner-only settings, GRC evidence rows for the M2 report). CodeQL runs through the repository's default setup.
