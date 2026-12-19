# OpesSemperDesigner

Multi-provider agent plugins (Claude, OpenAI, Gemini and others) for anti-slop UX/UI design.
Status: M2 design contract (skill plus a DESIGN.md checker; scanner and screenshots come in later milestones). Local-only, bring-your-own-key, no telemetry: prompts go only to the provider you choose.

## Develop

Requires [Bun](https://bun.sh) 1.2+ and Node 20+.

```sh
bun install
bun run check   # Biome, tsc, tests, build, Node smoke test
```

## Skill

The canonical skill is [`skills/anti-slop-design/SKILL.md`](skills/anti-slop-design/SKILL.md) (Agent Skills format), with
[tells](skills/anti-slop-design/references/tells.md) and [directions](skills/anti-slop-design/references/directions.md) loaded on demand.
Provider packaging and `npx skills add` arrive in M6, so copy the folder into your agent's skills directory for now.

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

## Docs

- [Milestones](docs/planning/milestones.md), [plan](docs/planning/plan.md), [severity scale](docs/planning/severity.md)
- [Architecture](src/README.md) and [ADRs](docs/adr/)
- [GRC checkpoint reports](docs/grc/reports/) and [security policy](SECURITY.md)

Commits follow [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/). Licence: Apache-2.0.
