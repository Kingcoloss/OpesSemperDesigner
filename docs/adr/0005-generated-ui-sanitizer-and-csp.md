# ADR-0005: Generated UI passes DOMPurify and renders under a closed CSP

- Status: Accepted (owner confirmed 2026-12-19 on the M3 PR)
- Date: 2026-12-19
- Refs: project instructions A4.19, A4.20, A4.24, A1.2; OWASP Top 10 for LLM Applications 2025 LLM05; OWASP ASVS 5.0.0
  1.2.2, 1.3.1, 1.3.4, 1.3.5, 3.4.3; gap G2 in the M2 GRC report; milestone M3

## Context

Rule A4.19: model output is untrusted. "Generated UI code passes an allowlist sanitizer (no inline handlers, no
`javascript:` URLs, no unvetted external scripts) and ships with a CSP." M2 closed the JSON half of gap G2
(`parseModelOutput`). The HTML half matters from M4 on, when the plugin renders generated UI for screenshots and
critique. ASVS 5.0.0 1.3.1 (level 1) requires untrusted HTML to be sanitized "using a well-known and secure HTML
sanitization library or framework feature", so a home-grown sanitizer would not meet our level 1 baseline.

Options considered:

| Option                                      | For                                                                                                                                | Against                                                                                                           |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Own allowlist sanitizer (zero dependencies) | No new package; can share the scanner's readers                                                                                    | Fails ASVS 1.3.1 as written; parser differentials and mutation XSS are a known trap                               |
| `sanitize-html`                             | Runs in Node without a DOM                                                                                                         | About ten transitive packages; its parser is not the browser's, so `<svg><style>` style mutation needs extra care |
| **DOMPurify**                               | Named by the OWASP XSS Prevention Cheat Sheet; uses a real DOM parser; handles namespace and mutation XSS; no runtime dependencies | Needs a DOM: a browser window, or jsdom in Node                                                                   |

## Decision

1. **Library.** `dompurify` 3.5.1, pinned exactly, used only in `src/adapters/sanitizer/dompurify-sanitizer.ts` behind
   the `HtmlSanitizer` port. Licence: MPL-2.0 OR Apache-2.0; we use it under Apache-2.0, the same as this project.
   The adapter takes a window, so M4 can sanitize inside the browser it renders with, or in Node with jsdom.
   `jsdom` 30.1.3 is a dev dependency for tests (jsdom 31 does not run on Bun 1.4, so Dependabot ignores `>=31`).
2. **Allowlist** (`PREVIEW_SANITIZER_CONFIG`): DOMPurify's HTML and SVG profiles, no MathML and no SVG filters, so
   scripts, event-handler attributes, `foreignObject`, `iframe`, `object`, `embed`, SVG animation elements and
   DOM-clobbering names are removed. Added on top: URLs only `http:`, `https:`, `mailto:`, `tel:` or relative (`data:`
   only for images); no `template`, `noscript`, `base`, `link`, `meta`; no `action`, `formaction`, `target`, `ping`,
   `srcset`. `<style>` and `style` attributes stay because a design preview needs CSS (ASVS 1.3.5 is level 2 and is met
   by the CSP below, which stops CSS from loading anything).
3. **Gate.** `prepareGeneratedUi(result, sanitizer)` is the only path from generated markup to a renderer. It
   enforces the 256 KiB model-output cap, sanitizes, and wraps the body in a document whose first head element after
   the charset is the CSP. It fails closed when the sanitizer throws. It returns the removed items for the critique
   step and the sanitizer id for the record.
4. **CSP** (`src/domain/generated-ui/preview-policy.ts`): `default-src 'none'; script-src 'none'; style-src
   'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; media-src 'none'; object-src 'none'; frame-src
   'none'; child-src 'none'; worker-src 'none'; manifest-src 'none'; form-action 'none'; base-uri 'none'`, plus
   `frame-ancestors 'none'; sandbox` when sent as a header. No script means "no unvetted external scripts" holds
   trivially; a vetted script would need a hash and an update to this ADR.

## Verification

- CI (`tests/sanitizer/`): 45 hostile inputs (classic vectors in the style of the OWASP XSS Filter Evasion Cheat Sheet,
  public DOMPurify mutation-XSS reports, and our policy) leave no forbidden element, no `on*` attribute and no unsafe
  URL scheme, judged on jsdom's parse of the output; sanitizing twice gives the same output; an ordinary generated
  screen (form, table, SVG icon, `<style>`, ARIA and data attributes) comes through unchanged.
- Local check in Chromium 158 on 2026-12-19 (Playwright, not yet in CI; M4 adds Playwright and makes it a test):
  each of the 45 inputs was loaded four ways and every element was hovered and clicked. Raw markup with no CSP ran
  script in 26 of 45 (the rest need a browser that still runs them, such as `vbscript:`, or are blocked by Chromium
  itself); raw markup under the CSP alone, sanitized markup with no CSP, and the full gate ran script in 0 of 45.
  Each layer stops the whole corpus on its own.

## Consequences

- Rendering generated UI never sees raw model output, and a sanitizer bypass would still meet a closed CSP.
- External images, fonts and stylesheets do not load in previews, and forms do not submit. The M4 renderer reports
  that as a limit of the preview. Allowing a local asset origin later means changing this ADR and the CSP test.
- Tailwind's CDN script and any other script in a generated page are removed, so script-styled pages render unstyled.
  How M4 renders a project's own build (rather than a generated snippet) is decided in M4.
- The scanner (ADR-0004) is unaffected: it reads source files and renders nothing.
