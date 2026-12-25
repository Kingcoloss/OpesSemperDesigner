# Milestones

Status date: 2026-12-23. Source of scope: project instructions Part B5 (features, in order) and Part A (controls).
Each milestone ends at a **checkpoint**: all exit criteria verified and CHANGELOG updated. Versions follow SemVer 0.y.z
until the public API is declared.

**Order (owner decisions, 2026-12-23):** M5, M6, M7, then an internal red/blue team test (S1), then one GRC evaluation
(S2). M0 to M4 each produced a GRC report; from M5 on, no milestone does.

| ID  | Milestone                         | Scope (instructions ref)                                                                                                                                              | Target version | Status      |
| --- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- | ----------- |
| M0  | Foundation                        | Repo structure (Clean Architecture), toolchain, CI, planning docs, severity scale, GRC baseline (A1-A5)                                                               | 0.0.1          | Done        |
| M1  | Skill core                        | Canonical `SKILL.md` (B1, B2) in Agent Skills format, `references/` tell catalogue and direction vocabulary (B5.1, B4)                                                | 0.1.0          | Done        |
| M2  | Design contract                   | DESIGN.md template, parser adapter to own JSON Schema model, contrast validator (errors), DTCG export, ADR for the pinned spec revision (B5.2)                        | 0.2.0          | Done        |
| M3  | Scanner                           | Zero-dependency code-tell scanner: CI exit codes, JSON/SARIF, ignore comments, optional post-edit hook (B5.3)                                                         | 0.3.0          | Done        |
| M4  | Visual verification               | Headless-Chrome screenshots at 390/768/1280/1440 px; reports "incomplete" when rendering is unavailable (B5.4)                                                        | 0.4.0          | Done        |
| M5  | Critique and commands             | Fresh-context reviewer / scored rubric (max 3 rounds); commands shape, critique, audit, polish, bolder, quieter (B5.5, B5.6)                                          | 0.5.0          | Done        |
| M6  | Multi-provider packaging          | Shims and manifests (Claude plugin, Codex, AGENTS.md, .cursor/rules, .gemini/, .windsurfrules), `npx skills add` (B5.7); no provider API adapters (owner, 2026-12-23) | 0.6.0          | Done        |
| M7  | Self-evaluation and first release | Eval set (domain x platform), before/after screenshots, scanner with vs without skill, SBOM, provenance, Scorecard, OpenSSF badge (B5.8, A3, A4.24)                   | 0.7.0          | In progress |

## Stages after the last feature

| ID  | Stage                       | Scope                                                                                                                                                                                                                                                                                            | Status      |
| --- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------- |
| S1  | Internal red/blue team test | Red: attack our own plugin only (prompt injection through files and pages, sanitizer and CSP bypass, escape from localhost mode, parser crashes, dependency attacks). Blue: fix what is found, add a regression test for each fix, and check that the controls really block or report the attack | Not started |
| S2  | GRC evaluation              | One report for the whole product (instructions A5.37), using the S1 results as evidence                                                                                                                                                                                                          | Not started |

- **S1 exit criteria:** every attack tried is listed with its result; no open P0 or P1 finding; each fix has a regression
  test that failed before it. It is an internal test, not an independent penetration test, and is reported that way.
- **S2 exit criteria:** self-contained HTML report (NIST AI RMF backbone) in `docs/grc/reports/` and in the project files;
  every control row has an owner, status, evidence link and review date; the risk register covers the risks recorded in
  ADRs since M4 and the S1 findings.

## Exit criteria per milestone

Every milestone also meets the **standard exit criteria**: CI green (lint, format, type check, tests,
dependency audit, secret scan), no open P0/P1 findings in its scope (see [severity.md](severity.md)),
CHANGELOG entry, new risks recorded in the milestone's ADR (they enter the risk register in S2).

- **M0** `bun run check` passes locally and in CI; architecture test proves the dependency rule; severity scale implemented and unit-tested; ADR-0001 recorded; built output runs on Node.
- **M1** `SKILL.md` under the size budget agreed in the brief; every tell has severity, "why it reads as AI" and a fix; licence check of any copied catalogue recorded.
- **M2** Parser rejects unknown keys (`additionalProperties: false`); contrast below WCAG 2 AA fails with a non-zero exit; `@google/design.md lint` runs in CI as conformance only; DTCG export round-trips the fixture set.
- **M3** One failing-then-passing fixture per rule (24px targets, `outline: none`, `div` + `onClick` without role, missing `prefers-reduced-motion`, streamed output without `aria-live`, `:invalid` before interaction); SARIF validates against the 2.1.0 schema; runs on Bun and Node.
- **M4** Screenshots at all four widths for the fixture app; missing browser produces an explicit "visual verification incomplete" result, never a pass.
- **M5** Reviewer has no access to the generator's context; rubric scores recorded; loop stops at 3 rounds and reports what remains.
- **M6** Skill passes the Agent Skills reference validator; Claude Code, Codex, Gemini CLI and `npx skills add` install it from a clean clone; shims are generated and checked for drift; hosts not run are listed as unverified (ADR-0009).
- **M7** Eval run recorded (test set, date, model version, anti-slop score, unsafe output, accessibility regressions, prompt-injection results); SBOM and provenance attached to the tagged release.

GitHub milestones mirror this table: https://github.com/Kingcoloss/OpesSemperDesigner/milestones
