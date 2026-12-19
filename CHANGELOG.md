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
- M2 design contract: DESIGN.md reader for our subset of the Google DESIGN.md format (spec `alpha`, pinned to `google-labs-code/design.md` tag 0.5.0), JSON Schema `schemas/design-contract.v1.schema.json`, internal model, and DTCG 2025.10 export (ADR-0003).
- Design-contract rules: WCAG 2 contrast of token pairs as a P0 error (FLR-01), unverifiable translucent pairs (DC-01), out-of-gamut colours (DC-02), section order (DC-03), unfilled template (DC-04), unrecorded reflex fonts (TYP-01).
- `opessemper-design` CLI (`check`, `export --format dtcg`); exit 0 pass, 1 fail, 2 usage or file error.
- `skills/anti-slop-design/assets/DESIGN.md` template; SKILL.md points to it and to the check command.
- `SchemaValidator` port with an Ajv adapter, and `parseModelOutput`, a fail-closed JSON Schema gate for model output (start of gap G2).
- `docs/ai-literacy.md` (gap G9).
- CI step: `@google/design.md lint` as a conformance check on the template and valid fixtures.
- Dependencies: `yaml` 2.9.1 and `ajv` 8.20.0 (runtime, bundled); `@google/design.md` 0.5.0 (dev only).
- GRC checkpoint report for M2 in `docs/grc/reports/`.
