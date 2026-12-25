# OpesSemperDesigner

Multi-provider agent plugins (Claude, OpenAI, Gemini and others) for anti-slop UX/UI design.
Status: M6 (skill with six commands, a DESIGN.md checker, a code-tell scanner, screenshots, an independent critique and packaging for several agents). Local-only, bring-your-own-key, no telemetry: prompts go only to the provider you choose.

## Install

In Claude Code:

```sh
claude plugin marketplace add Kingcoloss/OpesSemperDesigner
claude plugin install opessemper-designer@opessemper
```

Codex, Gemini CLI, Antigravity, Cursor, Devin Desktop and other agents: see [docs/install.md](docs/install.md).

## Develop

Requires [Bun](https://bun.sh) 1.2+ and Node 20+.

```sh
bun install
bun run check   # Biome, tsc, tests, build, Node smoke test
bun run shims   # regenerate provider manifests and shims after changing the skill or version
```

## Skill

The canonical skill is [`skills/anti-slop-design/SKILL.md`](skills/anti-slop-design/SKILL.md) (Agent Skills format), with
[tells](skills/anti-slop-design/references/tells.md) and [directions](skills/anti-slop-design/references/directions.md) loaded on demand.
Provider manifests and shims are generated from it ([ADR-0009](docs/adr/0009-multi-provider-packaging.md)).

## Design contract

Start from [`assets/DESIGN.md`](skills/anti-slop-design/assets/DESIGN.md) (Google DESIGN.md format, spec `alpha`, see
[ADR-0003](docs/adr/0003-design-contract-format.md)), then:

```sh
bun run build
node dist/infrastructure/cli/main.js check DESIGN.md            # exit 1 on contract errors or P0/P1 findings
node dist/infrastructure/cli/main.js export DESIGN.md --format dtcg > tokens.json
```

Contrast under WCAG 2.2 AA between token pairs is an error. Read [AI literacy](docs/ai-literacy.md) for what the checks
can and cannot tell you.

## Code-tell scanner

`opessemper-scan` reads CSS, SCSS, HTML, Vue, Svelte, Astro, JavaScript and TypeScript and reports defaults the code makes certain:
removed focus outlines, clickable `div`s, motion without `prefers-reduced-motion`, targets under 24 px, streamed output
without `aria-live`, and `:invalid` before interaction. No dependencies; runs on Node 20+ and Bun.

```sh
node dist/infrastructure/cli/scan-main.js .                    # exit 1 on P0/P1 findings, 2 if UI source was not read
node dist/infrastructure/cli/scan-main.js . --format sarif > scan.sarif
```

Rules, ignore comments, the GitHub Actions example and the optional Claude Code post-edit hook are in
[docs/scanner.md](docs/scanner.md) ([ADR-0004](docs/adr/0004-scanner.md)).

## Generated UI

Model-generated HTML is untrusted. `prepareGeneratedUi` passes it through an allowlist sanitizer (DOMPurify) and wraps
it in a preview document with a deny-by-default Content Security Policy ([ADR-0005](docs/adr/0005-generated-ui-sanitizer-and-csp.md)).

`opessemper-visual page.html` renders such a page in headless Chrome (sanitized, scripts and network off) and writes
full-page screenshots at 390, 768, 1280 and 1440 px. Without a usable browser it reports "visual verification
incomplete" and exits 2, never a pass. For a framework app, `opessemper-visual --url http://localhost:5173/` renders your running dev
server with scripts on and lets the browser reach only that origin ([ADR-0007](docs/adr/0007-visual-dev-server-mode.md)). See [docs/visual.md](docs/visual.md) ([ADR-0006](docs/adr/0006-visual-verification.md)).

## Commands and critique

The skill knows six commands: `shape`, `critique`, `audit`, `polish`, `bolder` and `quieter`
([steps](skills/anti-slop-design/references/commands.md)). Ask your agent for one by name.

`opessemper-critique` runs the checks, packs the evidence for a reviewer who did not make the design, validates the
reply and scores seven dimensions. It stops after 3 rounds and reports what remains.

```sh
node dist/infrastructure/cli/critique-main.js packet page.html          # writes the packet for the reviewer
node dist/infrastructure/cli/critique-main.js record page review.json   # exit 0 pass, 1 not a pass
```

See [docs/critique.md](docs/critique.md) ([ADR-0008](docs/adr/0008-critique-and-commands.md)).

## Docs

- [Install guide](docs/install.md)
- [Milestones](docs/planning/milestones.md), [plan](docs/planning/plan.md), [severity scale](docs/planning/severity.md)
- [Scanner guide](docs/scanner.md), [visual check guide](docs/visual.md), [critique guide](docs/critique.md)
- [Evaluation guide](docs/evaluation.md)
- [Architecture](src/README.md) and [ADRs](docs/adr/)
- [GRC reports](docs/grc/reports/) (M0 to M4; the next one follows the last feature) and [security policy](SECURITY.md)

Commits follow [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/). Licence: Apache-2.0.
