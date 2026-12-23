# ADR-0004: Zero-dependency code-tell scanner

- Status: Accepted (owner confirmed 2026-12-19 on the M3 PR)
- Date: 2026-12-19
- Amended by: [ADR-0010](0010-scan-scripts-and-incomplete.md) (scripts are read; an incomplete scan is not a pass)
- Refs: project instructions B5.3, B1.1, B2, A3.11, A4.22, A4.27; milestone M3; `skills/anti-slop-design/references/tells.md`

## Context

B5.3 asks for a scanner that finds code-certain tells with CI exit codes, JSON and SARIF output, ignore comments for
choices the brief requires, and an optional post-edit hook. It must have no dependencies and run on Bun and Node.
The six rules are the `(M3)` rows of the tell catalogue: FLR-02 (outline removed), FLR-03 (clickable `div`),
FLR-04 (no reduced-motion), FLR-05 (target under 24 px), CMP-03 (streamed output without a live region) and CMP-11
(`:invalid` before interaction). A finding shows an unchosen default, not AI authorship.

## Decision

1. **Own readers, no parser packages.** `src/domain/scanner/` holds a tolerant CSS reader (comments, strings,
   `url()`, at-rules, CSS nesting, the SCSS subset the rules need, `@apply`) and a tag reader for HTML, Vue, Svelte,
   Astro and JSX/TSX (attributes in every framework form, spreads, `<style>` blocks, JS strings, template literals,
   comments, regex literals and TSX type parameters). Neither builds a full tree or validates. A test walks the import
   graph of the scanner entry point and fails on any import that is not relative or `node:`
   (`tests/scanner/zero-dependency.test.ts`); the Node smoke test checks the bundle for third-party code.
2. **Separate binary.** `opessemper-scan` (`dist/infrastructure/cli/scan-main.js`, about 67 KB) so the scanner bundle
   does not carry the YAML and JSON Schema packages of `opessemper-design`. Files: `.css .scss .html .htm .vue .svelte
   .astro .jsx .tsx`. Plain `.js`/`.ts` are not read: `<` there is too often a comparison or a generic, and a wrong
   tag would be a false finding.
3. **Precision before recall.** A rule reports only what the source makes certain. Where another scanned file could
   change the answer, the rule stays silent instead of guessing:
   - FLR-02 accepts a replacement focus style for the same element key, a global `:focus-visible` style, or an
     ancestor `:focus-within` style, in any scanned file. An `outline` replacement must win the cascade (higher
     specificity, or equal and later in the same file; equal across files counts because file order is unknown).
     `:focus:not(:focus-visible)` is the correct pattern and is not reported.
   - FLR-04 is one finding per file. It is silent when the file mentions `prefers-reduced-motion`, when a scanned
     file has a `reduce` reset on `*`, or for `motion-safe:`/`motion-reduce:` utilities. Colour and opacity
     transitions are not motion.
   - FLR-05 only judges sizes the author set (Tailwind `w-/h-/size-` steps, arbitrary `[20px]`, `px`/`rem` in CSS or
     inline style) on native controls, links, and elements with a click handler or an interactive role. Unstyled
     native controls, visually hidden inputs, inline links without a display change and padded content-box sizes
     are not reported. The WCAG 2.5.8 spacing exception cannot be seen in code, so it is recorded with an ignore
     comment.
   - CMP-03 reports a file that streams (`useChat`, `EventSource`, `getReader()`, `stream: true` and similar) only
     when no scanned file has `aria-live="polite"`, `role="log"`, `role="status"` or `<output>`.
   - CMP-11 accepts `:not(:placeholder-shown)` and a validated/touched/dirty/submitted class or attribute as a gate.
   - Elements with a spread (`{...props}`) are not judged on attributes they may receive. Capitalised JSX tags are
     components and are not judged.
4. **Severity** comes from the catalogue (FLR-02 to FLR-05 P0, CMP-03 P1, CMP-11 P2). Files in a checkout, account,
   booking or support path are raised one level (`docs/planning/severity.md` rule 3). The default threshold is P1.
   A test keeps the scanner's ids and severities equal to the `(M3)` rows of `tells.md`.
5. **Ignore comments** record a choice: `opessemper-ignore RULE-ID: reason` covers its own line and the next;
   `opessemper-ignore-file RULE-ID: reason` covers the file. The reason is required. A directive with no reason or an
   unknown rule suppresses nothing and is reported as IGN-01 (P2). Suppressed findings stay in the JSON report with
   their reason and in SARIF as `suppressions` of kind `inSource`, so the record is auditable.
6. **Outputs.** Text (default), JSON (`schemas/scan-report.v1.schema.json`, JSON Schema 2020-12,
   `additionalProperties: false`) and SARIF 2.1.0 (validated in tests against the OASIS schema, pinned by commit and
   SHA-256 in `tests/fixtures/sarif/`). SARIF paths are relative to `%SRCROOT%`; no absolute local path is written.
   Exit codes: 0 pass, 1 a finding at or above the threshold, 2 usage error, missing path, or nothing scanned.
   Zero scanned files is never a pass.
7. **Limits** (A4.22): 1 MiB per file, 10,000 files, 64 MiB per scan, nesting 256 levels (JS, JSX, CSS) and 32 levels
   of `:is()`/`:not()`. Anything over a limit is listed under `skipped`. Symbolic links are not followed; dependency,
   build and dot directories are skipped. Hostile inputs that overflowed the stack during development, and the three
   regular expressions CodeQL flagged as polynomial on the M3 PR, are regression tests
   (`tests/scanner/robustness.test.ts`). Untrusted line text is cut with string methods, not patterns with adjacent
   quantifiers.
8. **Post-edit hook.** `opessemper-scan hook` reads a Claude Code `PostToolUse` event on stdin (validated, 1 MiB cap),
   scans the whole project so cross-file rules give the same answer as CI, and reports only findings in the edited
   file, as `{"decision":"block","reason":...}` with exit 0. Paths outside the project and unsupported files are
   ignored. Other agents' hook formats are adapters for M6.

## Consequences

- No supply-chain surface for the scanner, and it can run as a single file in any CI with Node 20+.
- The readers are heuristics. A construct they misread can hide a finding (a false negative) more often than it can
  invent one; each fix needs a failing test first (A3.11).
- Cross-file rules mean a scan of one folder can differ from a scan of the whole repository. The docs say to scan
  the project root in CI.
- What code cannot show stays with the render check (M4) and the reviewer (M5): contrast on images, focus hidden by
  sticky bars, layout at 390 px, motion started from JavaScript (`element.animate()`, animation libraries).
