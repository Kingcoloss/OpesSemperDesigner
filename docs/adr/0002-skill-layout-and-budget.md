# ADR-0002: Canonical skill location, size budget and catalogue format

- Status: Accepted (owner confirmed the budget on 2026-12-19)
- Date: 2026-12-19
- Refs: project instructions B5.1, B5.7, B7; milestone M1

## Context

M1 needs one canonical `SKILL.md` in Agent Skills format that every provider shim (M6) can reuse. The M1 exit criteria
require a size budget "agreed in the brief"; the brief did not set one. Instruction files must stay short, and detail
loads on demand.

## Decision

1. The skill lives at `skills/anti-slop-design/` (`name` equals the directory name, lowercase with hyphens, no vendor
   names). Shims in M6 point to it; they do not copy rules.
2. Budgets, enforced by `tests/skill/skill.test.ts`: `SKILL.md` at most 160 lines and 9,000 bytes (about 2,000 tokens);
   each file in `references/` at most 24,000 bytes. Current: 93 lines and 6 KB for `SKILL.md`, 12.9 KB for `tells.md`, 7.8 KB for `directions.md`. Raising a budget needs an ADR update.
3. The tell catalogue is Markdown tables with fixed columns (ID, severity, tell, why it reads as AI, fix, check) so the
   M3 scanner and the M7 eval set can read it. Severity uses the P0 to P3 scale in `docs/planning/severity.md`.
   `check` says whether a tell is decidable from `code`, needs a `render`, or needs `review`; `(M3)` marks the six
   scanner rules in B5.3.
4. The skill states Floor, Reflex and Finish tiers once; the catalogue holds the detail. Direction names are a
   vocabulary with measurable axes, and each carries a "Watch" line so no direction becomes a new default.
5. `skills/**/*.md` is excluded from the Biome formatter (`biome.json`). The formatter pads table cells with spaces, which made
   `tells.md` 27% larger and costs agent tokens on every load. Structure is checked by `tests/skill` instead.
6. The DESIGN.md format is not decided here. The skill lists the fields to record and says the format is finalised in M2.

## Consequences

- One rule set serves all providers; a provider limitation is documented in its shim, not by forking rules.
- The tests check structure (frontmatter, links, columns, severity values), not whether the advice is good. Quality of
  the advice is measured by the M7 eval set; until then it is reviewed by the owner.
- The catalogue will drift as defaults change; it is reviewed each release.
