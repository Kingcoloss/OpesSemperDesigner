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
