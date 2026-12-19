# Tell catalogue

A **tell** is a default that appears so often in generated UI that readers recognise it, usually because nobody chose it.
A match shows an unchosen default, not who wrote the page. A choice recorded in DESIGN.md with a product-specific reason
is not a finding. Defaults drift, so review this file at each release.

**Severity** (full scale in `docs/planning/severity.md`): P0 blocker, noticed by laypeople or a Floor violation.
P1 major, noticed by designers. P2 polish. P3 informational. Six or more distinct tells on one page: verdict "template", at least P1.
Any finding in checkout, account, booking or support is raised one level.

**Check**: `code` = decidable from source, `render` = needs a rendered page, `review` = needs a person or a fresh-context reviewer.
`(M3)` marks the rules the first scanner release implements. Entries are written for this project and are not copied from other catalogues.

Row format: ID, severity, tell, why it reads as AI, fix, check.

## Floor (accessibility and honesty)

| ID     | Sev | Tell                                                                                           | Why it reads as AI                                                       | Fix                                                                        | Check     |
| ------ | --- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------- | --------- |
| FLR-01 | P0  | Contrast below WCAG 2.2 AA (4.5:1 text, 3:1 large text and UI parts)                           | Soft grey-on-white looks "refined" and is rarely measured                | Compute ratios from the tokens; widen the lightness gap                    | code      |
| FLR-02 | P0  | `outline: none` or `outline: 0` with no replacement focus style                                | Reset snippets are pasted without the replacement                        | Style `:focus-visible` with a 3:1 ring and an offset                       | code (M3) |
| FLR-03 | P0  | Clickable `div` or `span` (`onClick`) with no role, tabindex or key handler                    | Generic elements give full styling control                               | Use `button` or `a`; if custom, add role, tabindex, Enter and Space        | code (M3) |
| FLR-04 | P0  | Animation or transition with no `prefers-reduced-motion` branch                                | Motion is added as decoration and the example never includes the opt-out | Wrap non-essential motion in a reduced-motion check                        | code (M3) |
| FLR-05 | P0  | Interactive target under 24x24 CSS px (WCAG 2.2, 2.5.8)                                        | Tight icon buttons and chip rows copied from dense demos                 | Minimum 24 px, prefer 44 px on touch, or allow spacing                     | code (M3) |
| FLR-06 | P0  | Focused element hidden under a sticky header, footer or cookie bar (2.4.11)                    | Sticky chrome is added without scroll padding                            | Set `scroll-padding` to the chrome height and Tab through the page         | render    |
| FLR-07 | P0  | An action possible only by dragging (2.5.7)                                                    | Kanban, slider and reorder demos are drag-first                          | Add buttons or keyboard controls that do the same                          | review    |
| FLR-08 | P0  | Login or recovery that needs a cognitive test, or blocks paste in password fields (3.3.8)      | Anti-bot flourishes added to look secure                                 | Allow paste and password managers, offer link or passkey sign-in           | review    |
| FLR-09 | P0  | Invented facts: metrics, logos, testimonials, reviews, user counts, press mentions             | Social-proof slots get plausible numbers                                 | Use real data, mark placeholders visibly, or drop the section              | review    |
| FLR-10 | P0  | Form that does not work: "Thank you" without a request, placeholder-only labels, silent errors | Demo forms are never wired                                               | Wire the handler or label the page a prototype; visible labels; error text | review    |
| FLR-11 | P0  | Layout breaks at 390 px: sideways scroll, overlap, clipped text                                | Only the desktop render was looked at                                    | Fluid layout; check 390, 768, 1280, 1440                                   | render    |
| FLR-12 | P0  | Keyboard trap, or an action unreachable by keyboard (custom modal without Esc or focus return) | Custom widgets skip the keyboard contract                                | Use native `dialog` or a tested primitive; test Tab and Esc                | review    |

## Typography

| ID     | Sev | Tell                                                                | Why it reads as AI                                              | Fix                                                                                                                    | Check  |
| ------ | --- | ------------------------------------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------ |
| TYP-01 | P1  | Unexamined Inter, Roboto, Arial or Space Grotesk as the font        | Most frequent in training data, chosen without a product reason | Choose the type voice from the direction, test with real content, record the reason; keeping one with a reason is fine | code   |
| TYP-02 | P1  | Tracked uppercase eyebrow above every heading                       | A copied rhythm of label, headline, grey subline                | Use an eyebrow only when it carries information, at most once per page                                                 | code   |
| TYP-03 | P1  | One word of the headline gradient-filled, italic or accent coloured | Cheap emphasis that fits any headline                           | Emphasise by size and weight contrast, or rewrite the headline                                                         | code   |
| TYP-04 | P2  | Sizes not drawn from a scale (many near-equal sizes)                | Values are invented per element                                 | Define a scale ratio in the contract and use only its steps                                                            | code   |
| TYP-05 | P2  | Body lines over about 75 characters or body text under 16 px        | Full-width text blocks on wide screens                          | Cap the measure near 45 to 75 characters                                                                               | render |

## Colour

| ID     | Sev | Tell                                                                    | Why it reads as AI                                 | Fix                                                                        | Check  |
| ------ | --- | ----------------------------------------------------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------- | ------ |
| COL-01 | P0  | Purple or indigo-to-blue gradient as the hero or brand colour           | The most recognised generated look                 | Derive the palette from the product and the emotion word; use colour roles | code   |
| COL-02 | P1  | Glow blobs, blurred colour orbs, neon on near-black as "AI dark mode"   | Decorative light stands in for hierarchy           | Remove them; build depth with surfaces and spacing                         | render |
| COL-03 | P1  | Grey text on a coloured background                                      | A safe-looking muted text colour reused everywhere | Derive text from the background hue and check the ratio                    | code   |
| COL-04 | P1  | Second-order default: cream background with a terracotta or clay accent | The common replacement once purple is avoided      | Record why it fits this product, or derive from real content               | render |
| COL-05 | P1  | Second-order default: near-black with one acid accent (lime, neon)      | Same replacement effect                            | Record the reason or choose from the direction                             | render |
| COL-06 | P2  | Monospace uppercase labels as chrome on every control                   | Reads as "technical" without a technical product   | Use mono for code and data only                                            | review |
| COL-07 | P2  | 01 / 02 / 03 numbering on sections or cards                             | Decoration borrowed from system pages              | Number only when order matters                                             | code   |
| COL-08 | P1  | Fake window dots (three coloured circles) on cards or mockups           | Mockup chrome added for atmosphere                 | Show the real product frame or none                                        | code   |
| COL-09 | P2  | No colour roles: many unrelated hues, accent on everything              | Colours picked per element                         | Define surface, text, accent and status roles                              | review |

## Layout

| ID     | Sev | Tell                                                                     | Why it reads as AI                            | Fix                                                                              | Check  |
| ------ | --- | ------------------------------------------------------------------------ | --------------------------------------------- | -------------------------------------------------------------------------------- | ------ |
| LAY-01 | P1  | Centred hero: badge, giant H1, grey subline, two buttons                 | The most repeated first screen                | Build the first screen from the product's own proof (real screen, task, content) | render |
| LAY-02 | P1  | Three identical icon cards in a row                                      | The forced triad as layout                    | Use the shape the content has: list, table, comparison; vary by importance       | render |
| LAY-03 | P1  | Page skeleton of hero, three cards, call to action                       | A template with no content-driven structure   | Order sections by what the user must decide                                      | review |
| LAY-04 | P2  | Default bento grid with tile sizes unrelated to importance               | Variety for its own sake                      | Size tiles by priority or use a plain grid                                       | review |
| LAY-05 | P2  | Cards inside cards                                                       | Every group gets a container                  | Group with spacing, dividers and headings                                        | render |
| LAY-06 | P2  | Uniform 1px grey border and one radius on every card                     | One style applied without hierarchy           | Differentiate by tone, spacing or elevation role                                 | code   |
| LAY-07 | P2  | Email sign-up band at the end of every page                              | Appended by habit                             | Add only where the product has a newsletter                                      | review |
| LAY-08 | P1  | App request answered with a marketing hero instead of the working screen | Landing pages are the common training example | Build the real product screen first                                              | review |

## Components and data

| ID     | Sev | Tell                                                                                          | Why it reads as AI                           | Fix                                                                                             | Check     |
| ------ | --- | --------------------------------------------------------------------------------------------- | -------------------------------------------- | ----------------------------------------------------------------------------------------------- | --------- |
| CMP-01 | P1  | Glass or backdrop blur on content surfaces or behind body text (P0 if text is under 4.5:1)    | A showcase effect applied everywhere         | Keep glass to platform navigation chrome (idiomatic on iOS 26); content gets solid surfaces     | code      |
| CMP-02 | P1  | AI or chat surface without stop, regenerate or error state                                    | Generation stops at the happy path           | Add queued, streaming, stopped, regenerating and error states with stop and regenerate controls | review    |
| CMP-03 | P1  | Streamed output not in an `aria-live="polite"` region, or auto-scroll that ignores the reader | Streaming is demoed visually only            | Add the live region; auto-scroll only near the bottom, else "Jump to latest"                    | code (M3) |
| CMP-04 | P1  | Emoji used as icons                                                                           | Fast to produce, no asset needed             | Use one consistent icon set with accessible names                                               | code      |
| CMP-05 | P2  | Rounded-square icon tile above every heading                                                  | A formula for feature lists                  | Drop the icon or use it where it aids recognition                                               | review    |
| CMP-06 | P1  | Hand-rolled modal, menu, combobox, tabs or date picker without a recorded reason              | Widgets are rewritten from scratch each time | Native element first, then a tested primitive, record the reason                                | review    |
| CMP-07 | P1  | Chart with truncated axis, values only on hover or colour-only series                         | Looks dramatic, hides scale                  | Start bars at zero, label values, add non-colour cues                                           | review    |
| CMP-08 | P1  | Unscannable table: unaligned numbers, no header or sort, dense or sparse rows                 | Tables rendered as styled lists              | Right-align numbers, fixed header, sensible row height                                          | review    |
| CMP-09 | P1  | Buried or competing primary action (more than one primary, over three secondary)              | Every button gets equal weight               | One primary per section, at most three secondary                                                | review    |
| CMP-10 | P1  | Missing states: loading, error, empty, success, disabled, focus-visible                       | Only the default state is drawn              | Design and show every state                                                                     | review    |
| CMP-11 | P2  | `:invalid` styling that fires before interaction                                              | Validation is styled on load                 | Use `:user-invalid`                                                                             | code (M3) |

## Motion

| ID     | Sev | Tell                                                                                                                   | Why it reads as AI                      | Fix                                                         | Check  |
| ------ | --- | ---------------------------------------------------------------------------------------------------------------------- | --------------------------------------- | ----------------------------------------------------------- | ------ |
| MOT-01 | P2  | Fade-up on every element at scroll                                                                                     | Default entrance effect                 | Animate only what explains a change                         | code   |
| MOT-02 | P2  | UI feedback outside about 120 to 180 ms, or bounce on utility controls                                                 | Default easing and durations            | Short ease-out, matching the direction                      | code   |
| MOT-03 | P2  | Animation on high-frequency actions (row hover, typing, toggles used all day)                                          | Delight added without frequency in mind | Remove or make instant                                      | review |
| MOT-04 | P1  | A non-Baseline feature as the only path (anchor positioning, scroll-driven animation, cross-document view transitions) | Newest feature used without a fallback  | Treat it as progressive enhancement with a working fallback | review |

## Copy

| ID     | Sev | Tell                                                                                       | Why it reads as AI              | Fix                                                | Check  |
| ------ | --- | ------------------------------------------------------------------------------------------ | ------------------------------- | -------------------------------------------------- | ------ |
| CPY-01 | P1  | Stock phrases: "Elevate your workflow", "Unlock the power of", "Seamlessly", "Supercharge" | Filler that fits any product    | State the concrete benefit in plain words          | code   |
| CPY-02 | P2  | Em-dash overuse and forced triads ("fast, simple, secure")                                 | Rhythm habit                    | Say one thing per sentence; list only what is true | code   |
| CPY-03 | P1  | Error text that only says "Something went wrong"                                           | The happy path is written first | Say what happened and give one fix                 | review |
| CPY-04 | P2  | Generic action labels ("Submit", "Learn more") where a verb and object fit                 | Labels are filled in last       | Name the action: "Send invoice"                    | code   |

## Process

| ID     | Sev | Tell                                                           | Why it reads as AI                 | Fix                                                               | Check  |
| ------ | --- | -------------------------------------------------------------- | ---------------------------------- | ----------------------------------------------------------------- | ------ |
| PRC-01 | P1  | One-shot visual generation: the first output ships             | Speed beats exploration            | Make at least three different candidates, pick, refine            | review |
| PRC-02 | P1  | No brief or recorded direction; defaults unrecorded            | Specificity was skipped            | Write the brief inference and the DESIGN.md decisions             | review |
| PRC-03 | P1  | Desktop-only check; no render at 390, 768, 1280, 1440          | Narrow screens are an afterthought | Render all four widths or report "visual verification incomplete" | render |
| PRC-04 | P1  | Claiming a check ("tested", "WCAG compliant") that did not run | Confident summaries are cheap      | List what ran with results and what could not run                 | review |
| PRC-05 | P1  | A design pass that changed logic, routing, handlers or props   | Scope creep while restyling        | Keep visual-only; diff-check; ask before any logic change         | review |

## Watch list (P3, no rules yet)

WCAG 3 conformance model and APCA (draft). ADA Title II dates (26 Apr 2027 and 26 Apr 2028). Interop 2026 results for anchor
positioning, scroll-driven animation and view transitions. Re-check these before each release.
