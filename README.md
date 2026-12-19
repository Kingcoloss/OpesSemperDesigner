# OpesSemperDesigner

Multi-provider agent plugins (Claude, OpenAI, Gemini and others) for anti-slop UX/UI design.
Status: M0 foundation, not usable yet. Local-only, bring-your-own-key, no telemetry: prompts go only to the provider you choose.

## Develop

Requires [Bun](https://bun.sh) 1.2+ and Node 20+.

```sh
bun install
bun run check   # Biome, tsc, tests, build, Node smoke test
```

## Docs

- [Milestones](docs/planning/milestones.md), [plan](docs/planning/plan.md), [severity scale](docs/planning/severity.md)
- [Architecture](src/README.md) and [ADRs](docs/adr/)
- [GRC checkpoint reports](docs/grc/reports/)

Commits follow [Conventional Commits 1.0.0](https://www.conventionalcommits.org/en/v1.0.0/). Licence: Apache-2.0.
