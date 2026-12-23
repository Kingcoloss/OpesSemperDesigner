# Project plan

Status date: 2026-12-23. Owner: OpesSemper Founder (`@Kingcoloss`). Milestones: [milestones.md](milestones.md).
Severity scale: [severity.md](severity.md). Architecture: [ADR-0001](../adr/0001-clean-architecture.md).

## 1. Goal

Multi-provider plugins (Claude, OpenAI, Gemini and others) that make coding agents produce anti-slop UX/UI:
designs whose defaults are chosen for the product, that pass the accessibility floor, and that are checked
by tools rather than by the agent's own claim. Released as global open source, local-only, bring-your-own-key,
no telemetry.

## 2. Lifecycle (ISO/IEC/IEEE 12207:2026, lightweight)

| Stage          | Output in this repo                                                           | Gate                             |
| -------------- | ----------------------------------------------------------------------------- | -------------------------------- |
| Requirements   | Issue with acceptance criteria, linked to a milestone                         | Criteria written before code     |
| Design         | ADR in `docs/adr/` for non-obvious decisions; schema/OpenAPI changes          | Reviewed in the PR               |
| Implementation | Small single-purpose PR on a short-lived branch, Conventional Commits         | CI green                         |
| Verification   | Unit > integration > e2e tests; eval set re-run on prompt/rubric/model change | Reported in PR with commands run |
| Release        | Tag `vX.Y.Z`, CHANGELOG, SBOM, provenance                                     | Milestone exit criteria met      |
| Maintenance    | Risk register and tell catalogue review each release and quarterly            | Review date recorded             |

## 3. Checkpoint routine

A checkpoint is the end of a milestone (or of a numbered step the owner asks for). At each checkpoint:

1. Verify the milestone's exit criteria and record what was run.
2. Update `CHANGELOG.md` and record new risks in the milestone's ADR.

After the last feature milestone (M7), two stages close the plan (owner decisions, 2026-12-23):

1. **Internal red/blue team test (S1)** of our own plugin: attack it, fix what is found, add regression tests.
2. **One GRC evaluation (S2)**: a **self-contained HTML report** (NIST AI RMF: Govern, Map, Measure, Manage; ISO 42001,
   ISO 27001:2022, SOC 2, EU AI Act and Thai PDPA mapped in one table), saved in `docs/grc/reports/` and in the project
   files under `reports/`. Wording is always "aligned with", "mapped to" or "self-assessed against". It replaces the
   report after every milestone, which M0 to M4 still had.

## 4. Quality characteristics (ISO/IEC 25010:2023)

| Characteristic                               | Why it matters here                            | How it is checked                                                                        |
| -------------------------------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Interaction capability (incl. accessibility) | The product's whole purpose                    | Scanner rules, contrast validator, screenshot review, rubric                             |
| Compatibility (provider and runtime)         | Many agents, Bun and Node hosts                | Adapter contract tests; Node smoke test of the build                                     |
| Maintainability                              | One rule set, many shims                       | Architecture dependency test, Biome, strict tsc, small modules                           |
| Security                                     | Model output and fetched content are untrusted | JSON Schema validation, sanitizer, secret scan, dependency audit, OWASP/ASVS refs in PRs |

## 5. Work breakdown (next actions)

- **M0 (this PR):** structure, toolchain, CI, docs, severity module, GRC baseline report.
- **M1 next:** write the M1 brief (size budget for `SKILL.md`, tell catalogue format), check licences of source catalogues, then draft.
- **M2:** pinned `google-labs-code/design.md` tag 0.5.0 (spec `alpha`) and recorded it in ADR-0003, with the reader, validator, DTCG export and template.
- **M3:** zero-dependency `opessemper-scan` (six `(M3)` rules plus IGN-01, text/JSON/SARIF, ignore comments, Claude Code hook; ADR-0004) and the generated-UI sanitizer plus preview CSP that close gap G2 (ADR-0005).

- **M4:** `opessemper-visual`, headless-Chrome screenshots at four widths, for generated HTML and a localhost dev server (ADR-0006, ADR-0007).
- **M5:** `opessemper-critique` (reviewer packet, scored rubric, at most 3 rounds) and the six commands in `references/commands.md` (ADR-0008).
- **M6 next:** provider adapters and packaging shims, including slash commands generated from `references/commands.md`.

## 6. Risks and assumptions

The last full risk register is in the M4 GRC report (`docs/grc/reports/`). Risks found after it are recorded in the ADR of
the milestone and merged into the register in the final GRC evaluation (S2). Key assumptions, to confirm with the owner when they matter:

- Severity P3 (advisory) extends the instructions' P0-P2 tell scale for watch-list and informational items; it never fails CI. Confirmed by the owner on 2026-12-19.
- The provider port is defined in M0 but no real provider adapter is written until M6 (simplicity, A1.2).
- MCP server is out of scope until a milestone asks for it; when added, stdio first (A4.26).
