# Critique rubric

Used by the `critique` command. `opessemper-critique packet` already contains this rubric and the tell list, so load
this file only when the tool is not available and the review is done by hand.

Scale: 0 broken, 1 weak, 2 uneven, 3 good, 4 excellent and specific to this product. Use "not assessed" when the
evidence is missing. Most first drafts are a 2.

| Dimension | Judge | 1 looks like | 3 looks like |
| --- | --- | --- | --- |
| hierarchy | What the eye meets first, second and third; one primary action per section; states (loading, empty, error) keep that order | Everything competes, or the main task is hard to find | The main task is clear within seconds and secondary items step back |
| type | Typeface fits the product; sizes come from a scale; line length and line height suit reading | Default face with no recorded reason, or many near-equal sizes | Few sizes with clear steps, readable measure, recorded choice |
| spacing | Spacing steps, alignment and grouping; related things sit closer than unrelated ones | Uniform gaps everywhere, or items drift off the grid | Groups read without boxes and alignment holds at every width |
| motion | From the source: purpose, duration (about 120 to 180 ms), easing, reduced-motion handling; no motion at all can be right | Motion as decoration, or slow motion on frequent actions | Motion only explains a change and stops for reduced motion |
| accessibility | Floor rules: contrast, visible focus, keyboard, labels, target size, live regions | A Floor rule fails | No Floor failure found in the screenshots or the source |
| responsive | All four widths: no sideways scroll, overlap or clipped text; the layout is rethought, not only stacked | Phone or tablet is broken or clearly an afterthought | Every width looks intended and keeps the main task in reach |
| anti-slop | Choices fit this product and are recorded; tells from the catalogue; honest content | The page would fit any product after a logo swap | Specific to the product; common defaults have a real recorded reason |

## Result

- A P0 finding caps its dimension at 1, a P1 finding at 2, whatever the reviewer gave.
- A severity in `references/tells.md` can be raised by the reviewer, never lowered. Checkout, account, booking and
  support pages raise every finding one level.
- Pass: every dimension assessed at 3 or more, no P0 or P1 finding, fewer than six distinct tells, all four widths
  rendered, and a reviewer who did not make the design. Anything else is not a pass; say which part is missing.
- At most 3 rounds. After that, report what remains.

## Reviewing by hand (no tool)

1. Give a fresh subagent or session only: this file, `references/tells.md`, DESIGN.md, the screenshots and the page
   source. No summary, no reasons, no earlier scores.
2. Ask for a score and a reason per dimension, findings with place and fix, and up to five things to keep.
3. Apply "Result" above yourself, write the scores of each round down, and say the review ran without the tool.
