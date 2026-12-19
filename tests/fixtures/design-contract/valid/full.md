---
version: alpha
name: Harbour Timetable
description: Fixture contract for a ferry timetable app used in tests. Not a real product.
colors:
  primary: "oklch(38% 0.07 230)"
  on-primary: "#FFFFFF"
  accent: "oklch(55% 0.13 45)"
  error: "#A3261B"
  on-error: "#FFFFFF"
  light:
    surface: "oklch(98% 0.005 230)"
    on-surface: "oklch(22% 0.02 230)"
    muted: "oklch(45% 0.02 230)"
  dark:
    surface: "oklch(20% 0.02 230)"
    on-surface: "oklch(94% 0.01 230)"
  link: "{colors.primary}"
typography:
  headline-lg:
    fontFamily: Source Serif 4, Georgia, serif
    fontSize: 2rem
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: -0.01em
  body-md:
    fontFamily: Inter, system-ui, sans-serif
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
  label-md:
    fontFamily: Inter, system-ui, sans-serif
    fontSize: 14px
    fontWeight: 600
    lineHeight: 1.3
    fontFeature: '"tnum" 1'
rounded:
  none: 0px
  sm: 4px
  md: 8px
spacing:
  unit: 4px
  sm: 8px
  md: 16px
  lg: 32px
  columns: 12
  gutter: "{spacing.md}"
motion:
  state-change:
    duration: 140ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 180ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.label-md}"
    rounded: "{rounded.sm}"
    padding: 12px
    height: 44px
  button-primary-hover:
    backgroundColor: "oklch(32% 0.06 235)"
  departure-row:
    backgroundColor: "{colors.light.surface}"
    textColor: "{colors.light.muted}"
---

# Harbour Timetable

## Overview

Calm and exact: commuters check the next departure in a few seconds, often outdoors on a phone.
One emotion word: dependable. Look to avoid: travel-brochure gradients and stock harbour photos.

### Decisions

| Item | Choice | Reason |
| --- | --- | --- |
| Body font | Inter | Tabular figures and wide language support for departure times; tested with real timetable data |
| Palette | Deep harbour blue with one warm accent | Matches the operator's existing signage so riders recognise it |

## Colors

Deep harbour blue for actions, warm accent only for delays.

## Typography

Serif headlines for station names, Inter for times.

## Layout

A 4px base unit; single column at 390px.

## Shapes

Small radii; rows are square.

## Motion & Micro-interaction

State changes in 140ms ease-out; nothing loops. Honour prefers-reduced-motion.

## Components

Primary button, departure row.

## Do's and Don'ts

- Do show the next departure first.
- Don't animate the timetable.
