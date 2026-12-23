# Visual check: `opessemper-visual`

Renders a generated HTML page in headless Chrome and writes full-page screenshots at 390, 768, 1280 and 1440 px, so
you (or the agent) can look at every width before calling a design done. Decision record:
[ADR-0006](adr/0006-visual-verification.md).

```sh
opessemper-visual page.html                      # text report, screenshots in .opessemper/visual/
opessemper-visual page.html --format json        # JSON, schema: schemas/visual-report.v1.schema.json
opessemper-visual page.html --out shots --browser "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
opessemper-visual --url http://localhost:5173/dashboard   # your running dev server, scripts on (ADR-0007)
```

## What it does

1. Refuses input over 256 KiB.
2. Starts headless Chrome with no proxy and no DNS, so nothing can reach the network.
3. Sanitizes the page with DOMPurify inside that browser ([ADR-0005](adr/0005-generated-ui-sanitizer-and-csp.md)
   allowlist): scripts, event handlers and unsafe URLs are removed.
4. Loads the result with the deny-by-default preview CSP and JavaScript off, one browser context per width.
5. Writes `<name>-<width>.png` and measures the page. Content wider than the screen is **FLR-11** (P0): the page
   scrolls sideways.

## Dev server mode (`--url`)

For apps that need JavaScript (React, Vue, Svelte, Vite, Next.js), start your dev server and pass its URL. Decision
record: [ADR-0007](adr/0007-visual-dev-server-mode.md).

- Only `localhost`, `127.0.0.1` or `[::1]` over `http` or `https`; anything else is refused before a browser starts.
- Scripts run. The browser can reach only that host and port: every other origin, including other local ports and
  redirects to them, is blocked inside the browser and listed in the report.
- No sanitizer and no preview CSP: this is your own project as your dev server serves it.
- Server not running, a redirect off the origin, or a missing width gives exit 2 "visual verification incomplete".
- The tool waits for `load` and up to 3 s for the network to go quiet. Check the screenshots for loading states.
- An API on another port, sign-in and cookies are not available, so screens that need them render without them.

## Results and exit codes

| Exit | Meaning                                                                                                                                                         |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0    | Screenshots at all four widths, no finding. Still look at them: a pass is not a design review.                                                                  |
| 1    | A finding (FLR-11). Fix the element wider than the screen.                                                                                                      |
| 2    | **Visual verification incomplete** (no browser, the browser failed, input refused, a width missing) or a usage error. Nothing was verified; report it that way. |

The report lists what the sanitizer removed and what the preview refused to load (external images, fonts,
stylesheets, CSS `@import`). Those parts are missing from the screenshots, so mention them when you report.

## Which browser

`--browser <path>`, else `OPESSEMPER_BROWSER`, else installed Google Chrome, else Playwright's Chromium
(`npx playwright install chromium`). Nothing is downloaded automatically. An explicit path that fails is reported; the
tool does not fall back to another browser.

## Limits

- In file mode, pages that need JavaScript render without it. Use `--url` with your dev server instead.
- Screenshots use the fonts installed on the machine; treat them as review evidence, not pixel baselines.
- Pages taller than 16,384 px are cut, and the report says so.
- Overlap, clipped text and the rest of the tell catalogue need a person or a reviewer ([critique](critique.md)) to look at the images.
- `--out` must be inside the current directory.

## Contributing

`tests/browser/` drives a real Chrome and is never skipped. Install Google Chrome or set `OPESSEMPER_BROWSER` before
`bun test`. CI uses the Google Chrome preinstalled on the GitHub ubuntu runner.
