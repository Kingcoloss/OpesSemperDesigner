# Source layout (Clean Architecture)

Dependencies point inward only: `infrastructure` -> `adapters` -> `application` -> `domain`.
`tests/architecture/dependency-rule.test.ts` fails the build if an inner layer imports an outer one.
Decision record: [ADR-0001](../docs/adr/0001-clean-architecture.md).

| Layer          | Folder            | Holds                                                                                  | May import                |
| -------------- | ----------------- | -------------------------------------------------------------------------------------- | ------------------------- |
| Domain         | `domain/`         | Pure types and rules: severity, findings, later tells, tokens, contrast                | nothing outside `domain/` |
| Application    | `application/`    | Use cases and ports (interfaces) such as `ModelProvider`                               | `domain/`                 |
| Adapters       | `adapters/`       | Provider adapters (one per vendor), reporters (JSON, SARIF), DESIGN.md parser, CLI     | `application/`, `domain/` |
| Infrastructure | `infrastructure/` | Composition root, env config, HTTP client with timeouts, file system, headless browser | all layers                |
