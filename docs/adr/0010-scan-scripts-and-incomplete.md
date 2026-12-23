# ADR-0010: Scan scripts, and never call an incomplete scan a pass

- Status: Proposed (awaiting owner confirmation on the pull request)
- Date: 2026-12-23
- Refs: project instructions A1.4, A3.11, A4.22, B1.8, B5.3, B5.5, B7; amends ADR-0004 decisions 2, 6 and 7

## Context

The first real use of the plugin (a dashboard, 2026-12-23) found two faults.

1. `opessemper-scan` said `PASS` and `0 skipped` for a page with three P0 violations, because the markup was in a template
   string in `app.js`. The same template in a `<script>` of the HTML file passed too. ADR-0004 left `.js` and `.ts` out
   because `<` there is often a comparison or a generic, but nothing in the result said so.
2. `opessemper-critique packet` listed for the reviewer only the files that the scanner reads. With the UI in `app.js`,
   the reviewer could not score motion, and a dimension without a score blocks a pass.

Agents often build small apps and dashboards this way, so the tool failed where it is used most.

## Options considered

| Option                                          | For                                       | Against                                                                                     |
| ----------------------------------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------- |
| Only report `.js` and `.ts` as skipped          | Small change, honest                      | Almost every web project would be "not fully scanned" for good, so people ignore the result |
| Search scripts for patterns such as `onclick=`  | Small                                     | Cannot tell strings, comments and code apart; false findings                                |
| Add a JavaScript parser package                 | Exact syntax                              | Breaks the zero-dependency rule of B5.3                                                     |
| **Read strings with the script reader we have** | No dependency; a tag in a string is a tag | What a script sets on an element directly stays unseen                                      |

## Decision

1. **Scripts are read.** `.js .mjs .cjs` as JSX, `.ts .mts .cts` without JSX (there `<` is a generic or an assertion),
   and the scripts inside HTML, Vue, Svelte and Astro files. The reader collects string and template literals. One that
   holds a tag is read as HTML; one that holds a CSS block, or a tagged template with declarations, is read as CSS. This
   also covers strings in `.jsx` and `.tsx`, which had the same gap.
2. **Run-time parts are unknown, not guessed.** `${...}` and joined expressions become one placeholder character. An
   attribute, class or value that contains it is not judged; a placeholder where an attribute could stand works like a
   JSX spread; a mixin in a CSS block can hold the focus style. A tag that the string never closes is dropped.
3. **`INCOMPLETE`, exit 2, `pass: false`** when there is no blocking finding but UI source was not read: over a size or
   depth limit, a template string without an end (the reader lost track), a named path that cannot be read, or a UI
   language we do not support. A blocking finding still gives `FAIL`, exit 1. Exit 2 matches `opessemper-visual`, where it
   means "verification incomplete". The JSON report gets a `complete` field. The schema stays v1 because no version has
   been released.
4. **Minified files in a folder** are listed but do not block: they are build output, like `dist`. A minified file that
   the user names does block.
5. **The packet lists every `--source` file**, also when the scanner skipped it, with a "Not scanned" note. Symbolic links
   stay out, because the target can be outside the project. The cap is 200 paths (was 50), named files first, and the
   command says when some are left out.

## Consequences

- CI that was green can turn red: new findings in scripts, or `INCOMPLETE` for a project with `.less`, `.php` or a source
  file over 1 MiB. That is the purpose; `opessemper-scan src` narrows the scan.
- Tests that contain bad markup on purpose are reported too. Record it with `opessemper-ignore-file`.
- Checked on about 5,700 real script files (this repository's dependencies, Bootstrap, TodoMVC, the styled-components site):
  no file lost track, under three seconds in total, and one kind of false finding, now a regression test (usage text
  such as `<url>` counted as a page for CMP-03).
- Still unseen, and listed in `docs/scanner.md`: `element.style`, `createElement` with `addEventListener`,
  `element.animate()`. A `PASS` says nothing about them; the render check and the reviewer cover part of it.
- Risk for the final register: the script reader is a heuristic. A misread hides a finding more often than it
  invents one. Likelihood 3 x impact 3, P2.
