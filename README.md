# OpesSemperDesigner

Multi-provider agent plugins (Claude, OpenAI, Gemini and others) for anti-slop UX/UI design.
Status: M1 skill core (instructions only; scanner and tooling come in later milestones). Local-only, bring-your-own-key, no telemetry: prompts go only to the provider you choose.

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

## Docs

- [Milestones](docs/planning/milestones.md), [plan](docs/planning/plan.md), [severity scale](docs/planning/severity.md)
- [Architecture](src/README.md) and [ADRs](docs/adr/)
- [GRC checkpoint reports](docs/grc/reports/) and [security policy](SECURITY.md)

Commits follow [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/). Licence: Apache-2.0.
