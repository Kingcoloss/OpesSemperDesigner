# ADR-0007: Visual check of a running local dev server

- Status: Accepted (owner chose this second M4 PR and confirmed the ADR on 2026-12-20, on decision cards in the project chat)
- Date: 2026-12-20
- Refs: project instructions B1.6, B5.4, A4.21, A4.26 (SSRF rules), A4.22; ADR-0005, ADR-0006; OWASP Top 10 for
  LLM Applications 2025 LLM05, LLM06; OWASP API Security Top 10 2023 API7 (SSRF); milestone M4

## Context

ADR-0006 renders generated HTML with the sanitizer, the CSP and scripts off. Product screens (B1.6) are usually
framework apps (React, Vue, Svelte, Vite, Next.js) that render nothing without JavaScript, so that path cannot check
them. The owner chose on 2026-12-19/20 to add a dev-server mode as a second M4 PR.

This mode runs the project's own code with scripts on. The code may be AI-written, but it is already running on the
user's machine in their own dev server and browser. What this mode must prevent is the page, or anything it loads,
reaching anywhere else from our headless browser: the internet, cloud metadata addresses or other services on the
machine (A4.26 lists loopback as an SSRF target; here only the one loopback origin the user names is allowed).

### Acceptance criteria (written before the code)

1. `opessemper-visual --url http://localhost:<port>/<path>` captures the four widths with scripts on.
2. Only `http:` or `https:` URLs on `localhost`, `127.0.0.1` or `[::1]`, with no user name or password, are accepted;
   anything else is `incomplete` (exit 2) without starting a browser.
3. The browser reaches only the dev server's origin. Requests to other origins, including other local ports and
   redirect hops, never leave the browser, and are listed in the report.
4. A dev server that is down, a page that leaves the origin, or a missing width is `incomplete`, never a pass.
5. Pop-ups and dialogs cannot stall the run.

## Decision

1. **URL check** (`src/domain/visual/local-url.ts`): WHATWG URL parse, scheme `http`/`https`, host exactly
   `localhost`, `127.0.0.1` or `[::1]` after normalisation, no credentials, at most 2,048 characters.
2. **Browser-level network block.** Chrome starts with `--proxy-server=http://127.0.0.1:9` (nothing listens),
   `--proxy-bypass-list=<-loopback>;<host>:<port>` for the dev server only, and a host resolver that resolves nothing
   but the loopback names. `<-loopback>` removes Chrome's built-in loopback bypass, so other local ports fail too.
3. **Request interception on top**, to report what was refused: same-origin requests continue, everything else is
   aborted and listed (at most 20 notes, 200 characters each).
4. **Page handling.** One fresh context per width, scripts on, service workers blocked, downloads off, pop-ups closed,
   dialogs dismissed. Wait for `load`, then up to 3 s for network idle (dev servers keep hot-reload sockets open). If
   the final URL is on another origin, the run is `incomplete`.
5. **Report.** `mode: "url"` with the URL and no sanitizer fields; JSON schema `visual-report.v1` gains a `mode`
   field (`html` or `url`). Same exit codes and FLR-11 as ADR-0006.

### Why the block lives in the browser

The first version relied on Playwright request interception alone. The redirect test showed that Chrome follows a
redirect hop without passing it back through interception, so a same-origin `302` to another local port reached that
port. Answering redirects ourselves (`route.fetch` with no redirects) has the same gap for the hop the browser
follows. The proxy and bypass rule close it for every request, whatever starts it; interception stays for reporting.

## Not covered

- WebSocket connections (hot reload) are not reported; they are still limited to the dev server by the proxy rule.
- `[::1]` is accepted but was not tested: the CI and development containers have no IPv6 loopback.
- Dev servers that need sign-in, cookies or a different origin for their API render as they would without them.
  Allowing a second origin is a later change to this ADR.

## Consequences

- Product screens built with a framework can be checked at four widths, with the same never-a-silent-pass rule.
- The page's own script runs in a headless browser on the user's machine, as it already does in their own browser;
  it cannot reach anything but the dev server.
- Screenshots may show loading states if the app renders later than 3 s after network idle; the agent must look.
