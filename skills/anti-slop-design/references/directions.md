# Direction vocabulary

A direction is one named, committed look, written down once as the design contract. These ten are starting vocabulary,
not a menu of safe picks and not a ban list: a direction chosen for a product-specific reason is never a tell. Do not
treat any entry as the new default; each carries its own "Watch" line for the second-order default it tends to produce.

## 1. Brief (ask or infer, then state what you inferred)

1. Product and the one job the screen does.
2. Audience: who, on which device, how often, under what pressure.
3. One emotion word (calm, urgent, playful, trusted, precise, warm).
4. One look to avoid, and why.
5. Real content that exists (copy, data, photos with credit). Missing content is marked as a placeholder.

## 2. Axes (measurable, so candidates can be compared)

| Axis        | Values                                                                                                                    |
| ----------- | ------------------------------------------------------------------------------------------------------------------------- |
| Density     | airy (base unit 8 px, section gap 64 px or more), balanced (base 8, gap 32 to 48), dense (base 4, row height 28 to 36 px) |
| Scale ratio | quiet 1.125 to 1.2, balanced 1.25 to 1.333, loud 1.5 or more                                                              |
| Type voice  | text serif, humanist sans, grotesque sans, geometric sans, slab, monospace, display serif                                 |
| Shape       | square (0), tight (2 to 4 px), soft (8 to 12 px), pill (full)                                                             |
| Elevation   | flat with rules, tonal surfaces, soft shadow, hard offset shadow                                                          |
| Colour      | one accent, two accents, polychrome; light, dark or both; neutrals tinted or pure                                         |
| Motion      | none, functional (120 to 180 ms ease-out), expressive (200 to 400 ms, reserved moments)                                   |
| Imagery     | none, credited photography, illustration, data graphics, type only                                                        |

**Candidate rule:** two candidates are "genuinely different" when they differ on at least three axes. Changing only colour does not count.

## 3. Ten named directions

### Editorial Print

- Feel: considered, literate, unhurried.
- Fits: long reading, essays, publications, portfolios with writing.
- Density: airy. Type: text serif body with a contrasting sans or display serif for heads. Scale: balanced.
- Shape: square. Elevation: flat with rules. Colour: one accent on tinted neutrals, light.
- Motion: none to functional. Signature: strong measure (45 to 75 characters), rules and captions as structure.
- Watch: cream plus clay accent becomes the default; record why paper tone suits this content.

### Swiss Grid

- Feel: rational, exact, neutral.
- Fits: documentation, institutions, product catalogues, tools that must feel trustworthy.
- Density: balanced. Type: grotesque sans, few weights. Scale: balanced to loud.
- Shape: square to tight. Elevation: flat. Colour: one accent, pure or lightly tinted neutrals.
- Motion: functional. Signature: a visible modular grid and flush-left text.
- Watch: grey-on-white with thin borders drifts into low contrast; measure ratios.

### Instrument Panel

- Feel: precise, fast, dense.
- Fits: monitoring, finance desks, admin consoles, developer tools used for hours.
- Density: dense. Type: grotesque or monospace for data, tabular figures. Scale: quiet.
- Shape: tight. Elevation: tonal surfaces. Colour: status colours with one accent, dark or both.
- Motion: functional, none on frequent actions. Signature: aligned numeric columns, keyboard-first, real filters.
- Watch: near-black plus one acid accent is the default here; justify the accent as a status colour.

### Civic Plain

- Feel: clear, fair, reassuring.
- Fits: public services, forms, health and benefits, anything legally required to be accessible.
- Density: balanced. Type: humanist sans, 18 px body or larger. Scale: balanced.
- Shape: tight. Elevation: flat with strong outlines. Colour: one accent, contrast well above AA, light.
- Motion: none. Signature: one question per screen, visible labels, plain-language errors.
- Watch: plain must not become unstyled; hierarchy still needs a deliberate scale.

### Warm Craft

- Feel: handmade, local, generous.
- Fits: food, makers, small shops, community projects.
- Density: balanced. Type: humanist sans or soft serif. Scale: balanced.
- Shape: soft. Elevation: tonal surfaces. Colour: two accents drawn from the product's own photography.
- Motion: functional. Signature: credited real photography and the makers' own words.
- Watch: terracotta and cream; take the palette from the actual photos instead.

### Quiet Luxury

- Feel: restrained, assured, rare.
- Fits: high-end goods, hospitality, advisory services.
- Density: airy. Type: display serif or fine grotesque, light weights with enough contrast. Scale: loud on one element only.
- Shape: square. Elevation: flat. Colour: neutrals plus one tone, either theme.
- Motion: expressive but slow and optional. Signature: one hero image or object, generous space.
- Watch: thin grey text; keep 4.5:1 and avoid empty pages that hide the price or action.

### Playful Geometric

- Feel: friendly, energetic, curious.
- Fits: education, consumer apps, children's and hobby products.
- Density: balanced. Type: geometric sans, heavy weights. Scale: loud.
- Shape: soft to pill. Elevation: hard offset shadow or flat colour blocks. Colour: polychrome with fixed roles.
- Motion: expressive, honouring reduced-motion. Signature: shapes as a system, consistent character.
- Watch: confetti and rainbow gradients; hold every colour to a role.

### Raw Utility

- Feel: honest, blunt, technical.
- Fits: developer tools, open-source sites, studios that sell craft over polish.
- Density: balanced to dense. Type: monospace or grotesque, default-looking on purpose. Scale: quiet.
- Shape: square. Elevation: flat with heavy rules. Colour: two colours plus black and white.
- Motion: none. Signature: visible structure, real content first, no ornament.
- Watch: mono caps chrome everywhere; use mono only for code and data.

### Clinical Calm

- Feel: safe, steady, clear.
- Fits: health, insurance, banking, legal, anything where mistakes are costly.
- Density: airy to balanced. Type: humanist sans. Scale: quiet to balanced.
- Shape: soft. Elevation: tonal surfaces. Colour: one cool accent plus semantic status colours, light.
- Motion: functional and sparse. Signature: confirm-before-commit patterns, visible state and undo.
- Watch: pale blue everything; spend colour on state and action.

### Newsroom Data

- Feel: informed, sceptical, exact.
- Fits: reports, dashboards for readers, charts with commentary.
- Density: balanced. Type: text serif for notes, tabular sans for figures. Scale: balanced.
- Shape: square. Elevation: flat with rules. Colour: restrained categorical set with a highlight colour.
- Motion: functional. Signature: annotated charts, zero-based axes, sources under every figure.
- Watch: decorative dashboards with invented numbers; every figure needs a source or a placeholder label.

## 4. Direction record (write once; fields until the DESIGN.md format is finalised)

- Name, one emotion word, one look to avoid, product, audience, device.
- Axis values from section 2, with the numbers used (base unit, scale ratio, radii, durations).
- Colour roles in OKLCH or CSS variables: surface, text, accent, status; with measured contrast pairs.
- Reflex decisions: item, choice, product-specific reason (one line each).
- Candidates considered and why the others were dropped.
- Real content sources and placeholders.

Borrow at most one trait from a second direction and name it. Mixed signals with no named primary are a tell (PRC-02).

## 5. Steering words (used by later commands)

- **Bolder:** raise one axis (scale ratio, contrast, density contrast) and cut something elsewhere. Do not add more effects.
- **Quieter:** lower scale ratio, reduce accents to one, drop decoration, keep the hierarchy.
- **Sharper / softer:** move Shape one step. **Denser / airier:** move Density one step.
- Every steering step re-checks the Floor and re-renders before it is called done.
