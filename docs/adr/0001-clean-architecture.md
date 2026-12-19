# ADR-0001: Clean Architecture with provider adapters as the outer layer

- Status: Accepted (pending owner review in the M0 PR)
- Date: 2026-12-19
- Refs: project instructions A2.9, A4.21, A4.23; milestone M0

## Context

The plugin must work with several AI providers and hosts (Claude, OpenAI, Gemini, others) and run on Bun and Node.
Instructions require one adapter interface per provider with no core edits when a provider is added, one internal
schema for request/response/error/usage, and model output treated as untrusted.

## Decision

Use four layers with dependencies pointing inward only:

1. `src/domain/`: pure rules and types (severity, findings; later tells, tokens, contrast). No I/O, no packages.
2. `src/application/`: use cases and ports. `ModelProvider` is the single provider port.
3. `src/adapters/`: one adapter per provider, plus reporters, DESIGN.md parser and CLI.
4. `src/infrastructure/`: composition root, env config, HTTP with timeouts, file system, headless browser.

The rule is enforced by `tests/architecture/dependency-rule.test.ts`, which also forbids package imports in
`domain/` and `application/`. Every adapter must pass `tests/contract/model-provider.contract.ts`.

## Consequences

- Adding a provider is a new file in `adapters/providers/` plus a contract test; core is unchanged.
- Some indirection for a small codebase. Mitigation: no use case or port is created before a milestone needs it.
- Imports use explicit `.ts` extensions (`allowImportingTsExtensions`); the published build is bundled by Bun for Node.
