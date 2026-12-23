# AI literacy: using OpesSemperDesigner well

Status date: 2026-12-19. Audience: people who install the plugin and people who maintain it. Read time about 5 minutes.
This page supports AI literacy as described in EU AI Act Art. 4. It is a self-assessed engineering document, not legal
advice; see "Legal status" at the end.

## 1. What the plugin is and is not

- It is a set of instructions (`skills/anti-slop-design/`) and local tools (`opessemper-design check`, the `opessemper-scan`
  code scanner, the `opessemper-visual` screenshot runner, the `opessemper-critique` review loop) that steer a coding agent toward product-specific, accessible UI.
- It does not contain or host an AI model. The model is the one you choose (Claude, OpenAI, Gemini or another) and
  runs under that provider's terms, with your own API key or subscription.
- It sends nothing anywhere by itself: no telemetry, no logs, no hosted storage. Your agent sends your prompts, code
  and files to your provider. Check that provider's retention and training settings before you use real data.

## 2. What the model can get wrong

| Risk                | What it looks like                                                               | What to do                                                                                                  |
| ------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Generic output      | The same purple gradient, centred hero and three cards on every product          | Give a real brief; ask for three different candidates; use the tell catalogue                               |
| Inaccessible output | Grey text that is hard to read, no focus ring, mouse-only controls               | Run the checks; Tab through the page; zoom to 200 %                                                         |
| Invented content    | Plausible metrics, logos, testimonials, quotes                                   | Use real data or visibly marked placeholders; never ship invented facts                                     |
| Claimed checks      | "Verified accessible" when nothing ran                                           | Ask what was run; the skill must say "visual verification incomplete" when it could not render              |
| Prompt injection    | A web page, design file or tool result that tells the agent to do something else | Treat fetched content as data; review every diff; never give the agent more permissions than the task needs |
| Unsafe code         | Inline event handlers, `javascript:` links, unvetted scripts                     | Review generated code like any untrusted contribution; keep a CSP                                           |

## 3. What the tools check, and what they cannot

`opessemper-design check DESIGN.md` reads the design contract and reports, with the P0 to P3 scale
([severity](planning/severity.md)):

- Contract errors: unknown keys, bad units, broken or circular references, unsupported colour syntax. These always fail.
- WCAG 2 contrast of token pairs (component text on background, `on-X` on `X`): under 4.5:1, or 3:1 for large text,
  is a P0 error. A translucent background is reported as "cannot be verified", not as a pass.
- High-frequency default fonts with no recorded reason, an unfilled template, section order.

It cannot see the rendered page, images, gradients, real content or behaviour. A clean result means "these tokens
pass these rules", not "this design is accessible" or "this design is good". A finding means a default was not chosen
on purpose; it never means the work was written by AI.

`opessemper-scan` reads UI code ([scanner guide](scanner.md)) and reports six defaults the code makes certain: a
removed focus outline, a clickable element with no role, motion with no reduced-motion handling, a target under
24 px, streamed output with no live region, and `:invalid` before interaction. It reports only what it is sure of, so
it misses more than it invents: a clean scan does not mean the page is accessible. It cannot see contrast on images,
focus hidden behind sticky bars, motion started from JavaScript, or the layout on a phone. An ignore comment records
a choice with its reason; it is not a way to make the check pass.

`opessemper-critique` ([critique guide](critique.md)) lets a second AI context score the design from 0 to 4 on seven
points. That score is one model's opinion with rules on top. Two reviewers can disagree, a reviewer can miss a fault,
and a pass is not proof of accessibility or taste. The tool cannot prove that the reviewer really had a fresh context.

## 4. What stays with people

- Taste and final design decisions belong to a person (instructions A1.5). The agent proposes; you choose.
- Look at the render at 390, 768, 1280 and 1440 px, use the keyboard, and try a screen reader on key flows.
- Give checkout, account, booking and support flows extra review: errors there hurt users most.
- If what you build has its own AI features (a chat panel, generated text or images), your product may have its own
  transparency duties toward its users (for example EU AI Act Art. 50). That is the product owner's responsibility.

## 5. For maintainers

- Changing a prompt, rule, rubric or supported model changes behaviour: log it in the CHANGELOG and re-run the
  evaluation set (instructions A3.13, A5.31; the eval set arrives in M7).
- Model output is untrusted (OWASP LLM05): it passes a JSON Schema gate (`parseModelOutput`, the DESIGN.md reader)
  before use, and generated HTML passes `prepareGeneratedUi` (allowlist sanitizer plus a deny-by-default CSP) before
  anyone previews it. Do not add a code path that renders or executes raw model output.
- Report vulnerabilities through [SECURITY.md](../SECURITY.md), never in a public issue.

## Legal status

EU AI Act Art. 4 requires providers and deployers of AI systems to take measures for sufficient AI literacy of
people dealing with their AI systems on their behalf. The project's current reading (M0 report) is that the plugin is
minimal risk and that this page is a reasonable measure for its users and maintainers. Not verified: whether
the Digital Omnibus (Reg. 2026/1744, in force 27 Jul 2026 per the M0 report) changed Art. 4. EUR-Lex was not
reachable from the build environment on 2026-12-19. Counsel review is open as gap G5 before the first public release.
