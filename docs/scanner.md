# Code-tell scanner (`opessemper-scan`)

Status date: 2026-12-19. Design record: [ADR-0004](adr/0004-scanner.md). Rule text and fixes come from the
[tell catalogue](../skills/anti-slop-design/references/tells.md) (rows marked `(M3)`).

The scanner reads UI source and reports defaults that the code makes certain: a removed focus outline, a clickable
`div`, motion with no reduced-motion handling, small targets, streamed output that screen readers miss, and error
styles that show before the user types. It has no dependencies and runs on Node 20+ and Bun.

A finding means a default was not chosen on purpose. It never means the code was written by AI.

## Run it

Until packaging lands in M6, build from source:

```sh
bun install && bun run build
node dist/infrastructure/cli/scan-main.js            # scans the current folder
node dist/infrastructure/cli/scan-main.js src app --format sarif > scan.sarif
```

| Option        | Values                  | Default |
| ------------- | ----------------------- | ------- |
| paths         | files or folders        | `.`     |
| `--format`    | `text`, `json`, `sarif` | `text`  |
| `--threshold` | `P0`, `P1`, `P2`, `P3`  | `P1`    |

Exit codes: `0` pass, `1` a finding at or above the threshold, `2` usage error, missing path, or no supported file
was scanned. A scan that reads nothing never passes.

Scan the project root. Three rules look across files (a global focus style, a reduced-motion reset, a live region
in a layout), so a scan of one folder can report what a full scan would not.

Files read: `.css .scss .html .htm .vue .svelte .astro .jsx .tsx`. Plain `.js` and `.ts` are not read. The scanner
skips `node_modules`, `dist`, `build`, `out`, `coverage`, `vendor`, dot folders, `*.min.*` files and symbolic links.

## Rules

Severity follows [severity.md](planning/severity.md). Files under a `checkout`, `account(s)`, `booking(s)` or
`support` path are raised one level, because errors there hurt users most.

| Rule   | Severity | Reports                                                                                                                                              | Stays silent when                                                                                                                                                                                 |
| ------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FLR-02 | P0       | `outline: none`/`0`, or Tailwind `outline-none`/`outline-hidden`/`outline-0`, with no focus style                                                    | a `:focus`/`:focus-visible` style for the same element wins the cascade, a global `:focus-visible` style exists, an ancestor styles `:focus-within`, or the reset is `:focus:not(:focus-visible)` |
| FLR-03 | P0       | `div`, `span`, `li`, `img`, `p`, `section`, `article`, `td`, `tr` with a click handler but no interactive role, `tabindex` or key handler            | the element has a spread (`{...props}`) or is a component (capitalised JSX tag)                                                                                                                   |
| FLR-04 | P0       | `animation`, movement `transition`, `scroll-behavior: smooth`, or Tailwind `animate-*`, `transition`, `scroll-smooth`, once per file                 | the file mentions `prefers-reduced-motion`, a scanned file has a `reduce` reset on `*`, the utility has `motion-safe:`/`motion-reduce:`, or it only fades colour or opacity                       |
| FLR-05 | P0       | a width or height under 24 CSS px set on a link, native control, or element with a click handler or interactive role                                 | the size is not set in code, the element is hidden or visually hidden, a link stays inline, a `min-` size reaches 24 px, or a content-box size has padding that may enlarge it                    |
| CMP-03 | P1       | a file that streams (`useChat`, `useCompletion`, `EventSource`, `getReader()`, `text/event-stream`, `streamText`, `stream: true`) and renders markup | any scanned file has `aria-live="polite"`, `role="log"`, `role="status"` or `<output>`                                                                                                            |
| CMP-11 | P2       | `:invalid` or Tailwind `invalid:`, `peer-invalid:`, `group-invalid:`                                                                                 | the selector also needs `:not(:placeholder-shown)` or a validated, touched, dirty, submitted or interacted class or attribute                                                                     |
| IGN-01 | P2       | an ignore comment with no reason or an unknown rule id                                                                                               | never                                                                                                                                                                                             |

What code cannot show, and what this scanner therefore does not claim: contrast against images or gradients, focus
hidden behind sticky bars, layout at 390 px, motion started from JavaScript (`element.animate()`, animation
libraries), the WCAG 2.5.8 spacing exception, and whether a design is good. Those stay with the render check (M4),
the reviewer (M5) and people.

## Record a deliberate choice

When the brief requires a choice that a rule reports, write the reason on the line above (it covers that line and
the next), or once at the top of the file:

```tsx
{
	/* opessemper-ignore FLR-05: icon toolbar meets the WCAG 2.5.8 spacing exception (32 px pitch) */
}
<button className="h-5 w-5">…</button>;
```

```css
/* opessemper-ignore-file FLR-04: motion is gated in tokens.css, which this repo imports first */
```

The reason is required. A comment with no reason or an unknown rule suppresses nothing and is reported as IGN-01.
Suppressed findings stay in the JSON report with their reason, and in SARIF as `inSource` suppressions, so a
reviewer can see every recorded choice. Never add an ignore comment only to make a check pass.

## Outputs

- **Text**: one line per finding (`file:line:column  severity rule message`) with its fix, then a verdict line.
- **JSON**: [`schemas/scan-report.v1.schema.json`](../schemas/scan-report.v1.schema.json) (JSON Schema 2020-12).
- **SARIF 2.1.0**: paths are relative to `%SRCROOT%`; no absolute local path is written. Validated in tests against
  the OASIS schema.

## GitHub Actions

Upload SARIF so findings show on the pull request. Pin actions by commit SHA, as this repository does.

```yaml
permissions:
  contents: read
  security-events: write
jobs:
  scan:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
      # Until M6 publishes a package, build the scanner from a pinned checkout of this repository.
      - run: node path/to/scan-main.js . --format sarif > opessemper.sarif
      - uses: github/codeql-action/upload-sarif@536ab0cf61cdc964bbc218ac93b5274e7c297b2c # v4.39.7
        if: always()
        with:
          sarif_file: opessemper.sarif
          category: opessemper-scan
```

## Claude Code post-edit hook (optional)

Add to `.claude/settings.json` in your project:

```json
{
	"hooks": {
		"PostToolUse": [
			{
				"matcher": "Edit|Write|MultiEdit",
				"hooks": [
					{ "type": "command", "command": "node path/to/scan-main.js hook" }
				]
			}
		]
	}
}
```

After each edit the hook scans the whole project (so cross-file rules match CI) and, if the edited file has findings
at or above the threshold, returns them to the agent as a `block` decision with the fixes. It ignores files outside
the project and file types it does not read. It never changes files. Add `--threshold P0` to report only P0.

## Limits

1 MiB per file, 10,000 files and 64 MiB per scan; nesting deeper than 256 levels or 32 levels of `:is()`/`:not()`
is not read. Anything over a limit is listed as skipped with the reason, never silently passed.
