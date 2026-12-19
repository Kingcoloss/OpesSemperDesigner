# ADR-0003: Design contract = Google DESIGN.md (pinned), our own schema, DTCG as export

- Status: Accepted (owner confirmed 2026-12-19 on the M2 PR)
- Date: 2026-12-19
- Refs: project instructions B1.3, B5.2, A4.19, A4.22, A4.27, A5.31; milestone M2; research `research/design-contract-format.md`

## Context

B5.2 asks for one design contract per project: a DESIGN.md file plus tokens, a validator where contrast failures are
errors, and an export to W3C Design Tokens (DTCG). The owner chose the Google DESIGN.md format as the source of truth.
That spec is alpha and says its schema and CLI will change. Its linter treats contrast as a warning, which is weaker
than our Floor rule. Model output (an agent often writes DESIGN.md) is untrusted and must pass a JSON Schema before it
touches CSS or HTML.

## Decision

1. **Pinned revision.** Spec version `alpha` as published in `google-labs-code/design.md` tag `0.5.0`, commit
   `326ec860e51fce0241ce4d750df0fe880a374759` (also `main` on 2026-12-19). `docs/spec.md` at that commit has SHA-256
   `8cb9671805be22b27ab12e4613312682716115fd40d6b17b5152dc11e9c99f7a`, identical to the copy inside the npm package
   `@google/design.md@0.5.0`. Licence: Apache-2.0 (LICENSE file in the repo and in the npm tarball; the package's
   `package.json` has no `license` field). The pin is recorded in code as `PINNED_SPEC`
   (`src/adapters/design-contract/google-design-md.ts`).
2. **One adapter.** Only `src/adapters/design-contract/google-design-md.ts` knows the file format. It splits the file
   (front matter, fenced `yaml` blocks, `##` sections, the decision table), parses YAML, validates the merged tree
   against our schema, and builds the internal model (`src/domain/design-contract/model.ts`). Rules work on the
   model only. A spec bump changes this adapter, the schema and the fixtures, nothing else.
3. **Our own JSON Schema** `schemas/design-contract.v1.schema.json` (2020-12, `additionalProperties: false`, size and
   length bounds, grammar patterns on every string that can reach CSS). Our subset is stricter than the spec:

   | Spec behaviour                                                       | Ours                                                                                                                                                     | Why                                                                                                      |
   | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
   | Unknown top-level key: warning                                       | Error                                                                                                                                                    | Exit criterion M2; typos fail loudly                                                                     |
   | Unknown component property (e.g. `borderColor`): accept with warning | Error                                                                                                                                                    | Same; describe extras in prose                                                                           |
   | Unknown spacing value: stored as string                              | Error; dimension (px, em, rem), number or reference only                                                                                                 | Values must be checkable                                                                                 |
   | Any CSS colour                                                       | hex, `rgb()`, `hsl()`, `oklch()`, `oklab()`                                                                                                              | Small, testable converter; named, `lab()`, `lch()`, `hwb()`, `color-mix()` rejected with a clear message |
   | `name`                                                               | Required, at most 120 characters                                                                                                                         | Spec schema lists it without "optional"                                                                  |
   | `version`                                                            | Must be `alpha` if present                                                                                                                               | Enforces the pin                                                                                         |
   | References                                                           | Whole-value `{path}` only; colour fields must resolve to `colors.*`, dimensions to `rounded.*`/`spacing.*`, component `typography` to a typography token | Type-safe resolution                                                                                     |
   | YAML                                                                 | Core schema, unique keys, no anchors or aliases, 256 KiB file, 32 blocks, nesting 20 levels below a category, reference chains 10                        | Entity-expansion and size limits (A4.22)                                                                 |
   | Section order: warning                                               | P2 finding                                                                                                                                               | Same weight as upstream                                                                                  |

   Accepted as in the spec: groups (`colors.light.surface`), flat/grouped name collisions as errors, duplicate
   sections and duplicate top-level keys across blocks as errors, unknown sections preserved, section aliases.
4. **Rules** (`src/domain/design-contract/rules.ts`), reported with the P0 to P3 scale:
   - `FLR-01` (P0, Floor): WCAG 2 contrast under 4.5:1, or 3:1 for large text (24 px, or 18.66 px at weight 700+),
     for every component `textColor`/`backgroundColor` pair and every `on-X` colour over `X` in the same group.
     Variants (`button-primary-hover`) inherit unset colours and typography from the longest component name they
     extend. Ratios are not rounded before comparing. This is an error at every threshold.
   - `DC-01` (P1): a translucent background has no known backdrop, so the pair is reported as unverifiable, never as a
     pass. Translucent text is composited over its background.
   - `DC-02` (P3): an OKLCH/Oklab colour outside sRGB; contrast uses the clipped value.
   - `TYP-01` (P1, Reflex): Inter, Roboto, Arial or Space Grotesk as a first font family with no row in the decision
     table (`| Item | Choice | Reason |`) that names it with a real reason.
   - `DC-03` (P2): known sections out of spec order. `DC-04` (P1): the unfilled template (`name` starts with `TEMPLATE`).
     Unreadable contracts are not findings: they always fail, whatever the threshold.
5. **DTCG is export only** (`src/adapters/design-contract/dtcg.ts`, Format Module 2025.10). Group names follow
   `@google/design.md export --format dtcg` (`color`, `spacing`, `rounded`, `typography`) plus `motion` as
   `transition` tokens. Colours export as sRGB components and hex; where that is lossy (OKLCH, uppercase or short hex,
   alpha) the DESIGN.md source is kept in `$extensions["com.github.kingcoloss.opessemperdesigner"].source`. `em`
   dimensions are not DTCG units: top-level `em` tokens are skipped with a warning; typography `em` values are
   converted to px when the font size is known. Components are not exported (DTCG has none). `fromDtcg` reads our
   own export back through the same schema gate, to prove the round trip; general DTCG import is out of scope.
6. **Dependencies.** `yaml@2.9.1` (ISC, no dependencies) parses YAML; `ajv@8.20.0` (MIT, four small dependencies)
   validates JSON Schema 2020-12 behind the `SchemaValidator` port, which the model-output gate
   (`parseModelOutput`) also uses. Both are pinned exactly, used only in `src/adapters/`, and bundled into `dist/`.
   Writing our own YAML parser or schema validator would be more code to get wrong (A1.2). The M3 scanner stays
   zero-dependency and does not import them.
7. **Conformance.** `@google/design.md@0.5.0` is a dev dependency only. CI runs `bun run conformance`: its `lint` must
   report zero errors on the template and every valid fixture. Its warnings are printed, not enforced. Our checker is
   the gate; `tests/integration/cli.test.ts` shows a 4.47:1 pair that upstream passes with a warning and we fail.

## Consequences

- A DESIGN.md that the upstream spec accepts can fail our reader (for example `borderColor` or a named colour). The
  error message names the key and the allowed form. Loosening a rule needs an update to this ADR.
- A spec bump is a logged change (A5.31): update the pin, the schema, the fixtures and this ADR; re-run the tests and
  the conformance step; note it in the CHANGELOG and the next GRC report.
- The DTCG `$schema` URL and token shapes follow the upstream exporter and our reading of the 2025.10 module. The
  design-tokens site was not reachable from the build environment, so the export has not been validated against the
  official DTCG JSON Schema yet (tracked in the M2 GRC report).
- Contrast is computed from tokens, not from rendered pages. A pair the tokens do not name (text on an image, a
  gradient) is not checked here; the M4 render check covers it.
