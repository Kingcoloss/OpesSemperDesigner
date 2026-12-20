# ADR-0006: Visual verification renders in headless Chrome through playwright-core

- Status: Accepted (owner confirmed 2026-12-20 on a decision card in the project chat)
- Date: 2026-12-19
- Refs: project instructions B5.4, B7, A1.2, A4.19, A4.21, A4.22, A4.24; ADR-0005; OWASP Top 10 for LLM Applications
  2025 LLM05, LLM06, LLM10; OWASP ASVS 5.0.0 1.3.1, 3.4.3; gap G11 in the M3 GRC report; milestone M4

## Context

B5.4: "Headless-Chrome screenshots at 390, 768, 1280, 1440 px. If rendering is unavailable, report visual verification
as incomplete." M4 exit criteria: screenshots at all four widths for the fixture app, and a missing browser gives an
explicit "visual verification incomplete" result, never a pass. ADR-0005 makes `prepareGeneratedUi` the only path from
generated markup to a renderer and left two questions for M4: how the sanitizer gets a DOM outside the test suite
(jsdom is a dev dependency only), and how to render a project's own build. Gap G11: the 45-vector browser XSS check ran
by hand and is not in CI.

### Acceptance criteria (written before the code)

1. `opessemper-visual page.html` writes full-page PNGs at 390, 768, 1280 and 1440 px and exits 0 only when all four
   exist and nothing measurable failed.
2. No browser, a browser that fails, a rejected input or a missing width gives `verification: "incomplete"`, exit 2 and
   no screenshot claim. Never exit 0.
3. Markup reaches the renderer only through `prepareGeneratedUi` (sanitizer, size cap, CSP).
4. The preview fetches nothing from the network; what it refused is reported.
5. Content wider than the viewport is reported as FLR-11 (P0, exit 1).
6. CI runs the 45 vectors in real Chromium with scripts on: each layer stops all of them; an unprotected control runs
   some, which proves the harness detects script.
7. The built CLI runs on Node.

## Options considered

| Option                                                             | For                                                                                                                                                                                             | Against                                                                                                |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Chrome's `--headless --screenshot` flags, no library               | No dependency                                                                                                                                                                                   | Viewport-only screenshots; cannot block the network per request, read layout size or detect script     |
| Own Chrome DevTools Protocol client over `--remote-debugging-pipe` | No dependency                                                                                                                                                                                   | About 300 lines of protocol code to maintain; pipe file descriptors behave differently in Bun and Node |
| Puppeteer                                                          | Mature                                                                                                                                                                                          | Downloads a browser on install unless configured; more transitive packages                             |
| **`playwright-core`**                                              | Zero dependencies, Apache-2.0, Microsoft-maintained; does not download a browser; request interception, full-page screenshots, CDP access; ADR-0005 already planned Playwright for the XSS test | 14 MB unpacked; must stay external to our bundle                                                       |

For the sanitizer's DOM: jsdom as a runtime dependency adds about 40 transitive packages and its latest major does
not run on Bun 1.4. Running DOMPurify inside the same Chromium that renders needs no new package and parses with the
renderer's own HTML parser, which removes the parser-differential class of mutation XSS that DOMPurify warns about.

## Decision

1. **Dependency.** `playwright-core` 1.66.1, pinned exactly, used only in `src/adapters/browser/playwright-chromium.ts`
   behind the `BrowserLauncher` and `VisualBrowser` ports, kept external in `bun build`. No browser is bundled or
   downloaded: the launcher uses `--browser` or `OPESSEMPER_BROWSER`, else installed Google Chrome, else Playwright's
   Chromium if the user installed it. An explicit path is never silently replaced by another browser.
2. **Sanitizer in the browser.** DOMPurify (`dompurify/purify.min.js` from the installed package, same pinned 3.5.1)
   runs in a blank page of that browser with network blocked, using the ADR-0005 allowlist. Its answer is checked
   before use. `HtmlSanitizer.sanitize` may now return a promise, so `prepareGeneratedUi` is async; it still fails
   closed, now also on a rejected promise.
3. **Three layers in the preview.** Sanitized markup, the ADR-0005 CSP as meta element and as response header
   (with `sandbox`), and JavaScript disabled in the rendering context.
4. **No network.** Chrome starts with `--no-proxy-server` and `--host-resolver-rules=MAP * ~NOTFOUND`, so nothing can
   leave the machine even if a request skipped interception. Interception serves only the preview document (from
   memory at `http://preview.invalid/`) and refuses everything else. Refused loads, from interception or from the CSP,
   are listed in the report (at most 20, 200 characters each).
5. **Captures.** Viewports 390x844, 768x1024, 1280x800 and 1440x900, device scale 1, full page, animations stopped,
   cut at 16,384 CSS px (reported as `clipped`). Layout size comes from `Page.getLayoutMetrics`. Timeouts: 30 s for
   launch and for each page step.
6. **Result.** `verifyVisual` returns `complete` only with a capture at every requested width; anything else is
   `incomplete` with a reason. Exit codes: 0 complete with no finding, 1 a finding, 2 incomplete or usage error.
   JSON shape: `schemas/visual-report.v1.schema.json`.
7. **Files.** Screenshots go to `--out` (default `.opessemper/visual`), which must resolve inside the current directory;
   file names are reduced to `[A-Za-z0-9._-]` (A4.21, LLM06). Input over 256 KiB is refused before it is read (LLM10).
8. **CI.** `tests/browser/` runs on the runner's Google Chrome: the fixture app at four widths, FLR-11, the network
   block, the JavaScript-off layer, and the 45 vectors four ways (control, CSP only, sanitizer only, full gate).
   These tests are never skipped; without a browser they fail.

## Not decided here

Rendering a project's own running build (for example a Vite or Next.js dev server on localhost) needs scripts on and a
loopback-only network rule, which is a different security model from this sanitized preview. The owner decides on the
M4 thread whether it is a second M4 PR with its own ADR or a later milestone.

## Consequences

- External images, fonts and stylesheets do not appear in screenshots; the report lists them so the agent says so.
- `<html>` and `<body>` attributes are dropped by the sanitizer; `<style>` from `<head>` is kept.
- Screenshots depend on the fonts installed on the machine; they are evidence for review, not pixel baselines.
- Overlap and clipped text (the rest of FLR-11) still need a person or the M5 reviewer to look at the screenshots.
- The CI job depends on the runner's Chrome version; the report records the version it used.
