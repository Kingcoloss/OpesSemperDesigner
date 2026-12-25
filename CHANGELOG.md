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
- M3 scanner: zero-dependency `opessemper-scan` CLI for CSS, SCSS, HTML, Vue, Svelte, Astro, JSX and TSX with rules FLR-02 (focus outline removed), FLR-03 (clickable element without role), FLR-04 (motion without `prefers-reduced-motion`), FLR-05 (target under 24 px), CMP-03 (streamed output without `aria-live`), CMP-11 (`:invalid` before interaction) and IGN-01 (malformed ignore comment); checkout, account, booking and support paths raised one severity level (ADR-0004).
- Scanner outputs: text, JSON (`schemas/scan-report.v1.schema.json`) and SARIF 2.1.0 (validated in tests against the pinned OASIS schema); exit 0 pass, 1 fail, 2 usage error or nothing scanned.
- Ignore comments `opessemper-ignore RULE-ID: reason` and `opessemper-ignore-file RULE-ID: reason`; suppressed findings are kept in JSON and SARIF.
- `opessemper-scan hook`: optional Claude Code `PostToolUse` hook that reports findings in the edited file.
- `docs/scanner.md` (rules, ignore syntax, GitHub Actions and hook examples); SKILL.md tells the agent to run the scanner.
- Generated-UI gate (closes gap G2): `HtmlSanitizer` port, DOMPurify adapter with an allowlist configuration, `prepareGeneratedUi` and a deny-by-default preview CSP (`PREVIEW_CSP`, `PREVIEW_CSP_HEADER`, `previewDocument`); 45 XSS vectors in tests (ADR-0005).
- Dependencies: `dompurify` 3.5.1 (runtime, not in the scanner bundle); `jsdom` 30.1.3, `@types/jsdom` 30.0.0 and `ajv-draft-04` 1.0.0 (dev only). Dependabot ignores jsdom 31+, which does not run under Bun 1.4.
- Biome lint and tsc skip `tests/fixtures/**` (fixtures are intentionally bad code).
- GRC checkpoint report for M3 in `docs/grc/reports/`.
- M4 visual verification: `opessemper-visual` CLI renders a generated HTML page in headless Chrome and writes full-page screenshots at 390, 768, 1280 and 1440 px; scripts off, network blocked, refused loads reported; FLR-11 sideways scroll as a P0 finding; exit 0 pass, 1 finding, 2 "visual verification incomplete" or usage error (ADR-0006).
- `BrowserLauncher` and `VisualBrowser` ports, `verifyVisual` use case, Playwright adapter that runs DOMPurify inside the rendering browser; JSON report schema `schemas/visual-report.v1.schema.json`; user guide `docs/visual.md`.
- Browser tests in CI (closes gap G11): the 45 XSS vectors in real Chromium with scripts on, four ways (unprotected control, CSP only, sanitizer only, full gate).
- Dependency: `playwright-core` 1.66.1 (runtime, external to the bundle; no browser download).
- `opessemper-visual --url`: screenshots of a running dev server on `localhost`, `127.0.0.1` or `[::1]` with scripts on; the browser can reach only that origin (dead proxy with a single bypass), everything else is refused and listed; `verifyVisualUrl` and `parseLocalUrl`; report field `mode` (`html` or `url`) (ADR-0007).
- GRC checkpoint report for M4 in `docs/grc/reports/`.
- M5 critique: `opessemper-critique` CLI (`packet`, `record`, `report`). Runs the scanner, screenshots and design-contract check, writes one packet for a reviewer with a fresh context, validates the reply against `schemas/design-review.v1.schema.json`, scores seven dimensions and stops after 3 rounds with a list of what remains; exit 0 pass, 1 not a pass, 2 refused or usage error (ADR-0008).
- Critique rules in code: catalogue severities cannot be lowered, P0 and P1 findings cap a score, missing evidence or a reviewer that shared the maker's context never passes; records follow `schemas/critique-report.v1.schema.json`.
- Six commands in the skill: shape, critique, audit, polish, bolder and quieter (`references/commands.md`), and the critique rubric (`references/rubric.md`).
- `docs/critique.md` user guide.
- M6 packaging: Claude Code plugin and marketplace, Agent Plugins `plugin.json` (Codex, Antigravity), Gemini CLI extension, slash-command shims for the six commands, project rule files in `shims/project/`, all generated by `scripts/generate-shims.ts` (`bun run shims`) with a drift test (ADR-0009).
- `docs/install.md`: install routes per agent, `npx skills add`, and how to install the check tools from a clone.
- M7 evaluation: ten cases in `evals/` for `claude plugin eval` (six design briefs, prompt injection, an unrelated request, the `shape` and `critique` slash commands), `bun run eval` to measure the generated pages with our checks and a blind reviewer, and `docs/evaluation.md` (ADR-0011).

### Changed

- M6 scope is packaging only (owner decision, 2026-12-23): no provider API adapters.
- Plan: no GRC report per milestone from M5 on. After M7 come an internal red/blue team test and one GRC evaluation (`docs/planning/`).
- `HtmlSanitizer.sanitize` may return a promise and `prepareGeneratedUi` is now async (it fails closed on a rejected promise too).
- `opessemper-scan` returns INCOMPLETE and exit 2 instead of PASS when UI source was not read (unsupported UI language, over a limit, or lost track). JSON report: new field `complete`, and `pass` is false for an incomplete scan (ADR-0010).

### Fixed

- SKILL.md frontmatter: `version` and `spec` moved under `metadata:`; strict Agent Skills validators rejected the skill before.
- `opessemper-scan` reported PASS with "0 skipped" when the UI was in `.js` or `.ts` files or in a `<script>`. It now reads scripts, with the markup and CSS in their strings (ADR-0010).
- `opessemper-critique packet` left files given with `--source` off the reviewer's list when the scanner could not read them, so such a page could never pass. It now lists all of them except symbolic links.
