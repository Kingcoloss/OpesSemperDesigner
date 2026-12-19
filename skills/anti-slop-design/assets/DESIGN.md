---
version: alpha
name: TEMPLATE (replace with the product name)
description: One sentence on the product, the audience and the direction.
colors:
  # Grey placeholders with zero chroma. Replace every value with colours derived from the brief.
  primary: "oklch(30% 0 0)"
  on-primary: "oklch(99% 0 0)"
  surface: "oklch(98% 0 0)"
  on-surface: "oklch(22% 0 0)"
  muted: "oklch(45% 0 0)"
  error: "oklch(45% 0 0)"
  on-error: "oklch(99% 0 0)"
typography:
  # Set fontFamily from the direction. Inter, Roboto, Arial and Space Grotesk need a recorded reason.
  headline-lg:
    fontFamily: serif
    fontSize: 2rem
    fontWeight: 600
    lineHeight: 1.2
  body-md:
    fontFamily: sans-serif
    fontSize: 1rem
    fontWeight: 400
    lineHeight: 1.5
  label-md:
    fontFamily: sans-serif
    fontSize: 0.875rem
    fontWeight: 600
    lineHeight: 1.3
rounded:
  sm: 4px
  md: 8px
spacing:
  unit: 4px
  sm: 8px
  md: 16px
  lg: 32px
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label-md}"
    rounded: "{rounded.sm}"
    padding: 12px
    height: 44px
---

# TEMPLATE (replace with the product name)

Fill this in after the brief and the direction (see `references/directions.md`). Every value above is a grey
placeholder, not a choice. `opessemper-design check DESIGN.md` reports the file as an unfilled template (DC-04) until
the name changes, and fails any text pair under WCAG 2.2 AA contrast.

## Overview

- Product, audience, device:
- One emotion word:
- One look to avoid:
- Direction (from `references/directions.md`) and the one trait borrowed from a second direction, if any:
- Real content available, and what is a visibly marked placeholder:

### Decisions

Record every Reflex default kept on purpose (font, palette, hero layout, card rows, radii, gradients, glass, scroll
reveals). Keeping a common default is fine when the reason is specific to this product.

| Item | Choice | Reason |
| --- | --- | --- |
| Body font | TEMPLATE | TEMPLATE |

## Colors

Colour roles (surface, text, accent, status) and what each is for. Every text colour has an `on-` partner or a
component pair so the checker can measure it.

## Typography

Type voice, scale ratio and the steps used. Body text at least 16 px.

## Layout

Base unit, spacing scale, grid or flow, behaviour at 390, 768, 1280 and 1440 px.

## Elevation & Depth

How hierarchy is shown (tone, borders, shadow) and where it is never used.

## Shapes

Radii per element type, and why.

## Motion & Micro-interaction

What moves and what never moves; state changes 120 to 180 ms ease-out; behaviour under `prefers-reduced-motion`.

## Voice & Content Strategy

Tone, capitalisation, action labels, empty, loading and error wording.

## Components

Every state: default, hover, focus-visible, active, loading, error, empty, success, disabled. Name the source of each
complex widget (native element, headless library, or custom with a reason).

## Do's and Don'ts

- Do keep one primary action per section.
- Don't ship a text pair under 4.5:1 (3:1 for large text).
