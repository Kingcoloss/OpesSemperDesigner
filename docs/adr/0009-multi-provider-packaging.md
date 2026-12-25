# ADR-0009: One repository root as the plugin for every provider

- Status: Accepted (the owner chose "packaging only" on 2026-12-23 and approved the merge on 2026-12-25)
- Date: 2026-12-23
- Refs: project instructions B5.7, A1.2, A4.21, A4.24, A5.36; ADR-0002; milestone M6

## Context

B5.7 asks for one canonical `SKILL.md`, per-provider shims (Claude plugin, Codex plugin, AGENTS.md, `.cursor/rules`,
`.gemini/`, `.windsurfrules`), `npx skills add`, and one shared rule set. ADR-0002 adds that shims point to the skill and
do not copy rules.

The first M6 row in `milestones.md` also listed provider API adapters, a shared contract suite, a live suite and a
vendor record per provider. No feature calls a model: the plugin runs inside a host agent that already does. The owner
chose **packaging only** on 2026-12-23. The `ModelProvider` port and its recorded adapter stay; no API adapter is
written. A5.33 (vendor record) does not apply while the project is local-only (A5.36).

### Acceptance criteria

1. The skill passes the reference validator (`skills-ref validate`).
2. Claude Code, Codex and Gemini CLI install the plugin from a clean clone and list the skill; `npx skills add` installs it.
3. Every shim is generated from `package.json`, the skill frontmatter and `references/commands.md`; a test fails on drift.
4. No shim copies rule text. The plugin root ships no hook, MCP server or executable.

## Options considered

| Option                                               | For                                            | Against                                                                                     |
| ---------------------------------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------- |
| A folder per provider with its own copy of the skill | Small installs                                 | Several copies of one rule set; `npx skills add` would find duplicates                      |
| **The repository root is the plugin**                | One skill folder that every manifest points at | Claude Code, Codex and Gemini copy the whole repository, including source and test fixtures |

## Decision

1. **Manifests at the root:** `plugin.json` (Agent Plugins, read by Codex and Antigravity), `.claude-plugin/plugin.json`
   and `.claude-plugin/marketplace.json` (Claude Code; Codex reads this marketplace too), `gemini-extension.json`.
2. **Agent Plugins schema 1.0.0, not the newer 1.1.0.** Codex 0.180.0 rejects a 1.1.0 manifest with "missing or invalid
   plugin.json" and installs a 1.0.0 one. Revisit when Codex accepts 1.1.0.
3. **Command shims** only where the host has its own command format: `commands/*.toml` (Gemini CLI) and
   `shims/claude/commands/*.md` (Claude Code, named in `.claude-plugin/plugin.json`). Antigravity converts every file in
   `commands/` to a skill, so one folder holding both formats gave it each command twice. Codex and Cursor invoke the
   skill and name the command.
4. **Project rule files** in `shims/project/`: AGENTS.md, Cursor, Devin, `.windsurfrules` and `.gemini/commands/`.
5. **Generator:** `scripts/generate-shims.ts` (`bun run shims`). Generated files are excluded from the Biome formatter,
   which rewrites Markdown frontmatter.
6. **Frontmatter fix:** `version` and `spec` now sit under `metadata:`. Before this, the reference validator rejected
   the skill.
7. **Versions** in the manifests come from `package.json`.
8. **No publishing** to npm or any marketplace directory. The check tools are installed from a clone (`npm link`).

## Verification (2026-12-23)

| Host                  | Run                                                                 | Result                                                                                     |
| --------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| skills-ref 0.1.1      | `agentskills validate`                                              | Failed before the fix, passes after                                                        |
| Claude Code 2.1.357   | `plugin validate`, `marketplace add`, `install`, `details`          | Installed; skill and six commands listed                                                   |
| Codex 0.180.0         | `marketplace add`, `plugin add`, `debug prompt-input`               | Installed; skill present in the model prompt                                               |
| Gemini CLI 0.74.1     | `extensions validate`, `install`, `skills list`                     | Installed; skill enabled                                                                   |
| skills 1.12.2         | `add --list`, `add -a claude-code codex cursor gemini-cli windsurf` | Installed to `.agents/skills/`, linked in `.claude/skills/`                                |
| Antigravity CLI 1.6.3 | `plugin validate`, `plugin install`, `plugin list`                  | Installed; skill listed, commands converted to skills; not signed in, so no prompt was run |
| Cursor, Devin Desktop | Not run                                                             | Written from documentation only                                                            |

Claude Code, Codex, Gemini CLI, Antigravity and the skills CLI also installed from the pushed GitHub branch (in a `skills` tree URL,
write a `/` in a branch name as `%2F`). No command shim was run against a live model.

## Consequences and risks for the final risk register

- **Provider formats drift** and an install breaks. Likelihood 4 x impact 3, P1. Treatment: mitigate; repeat the
  verification table before each release.
- **Installs follow `main`**, so a bad or malicious change to the skill reaches users' agents. Likelihood 2 x impact 5,
  P1. Treatment: mitigate; reviewed PRs with required checks, no hooks or executables in the plugin, tagged releases
  in M7.
- **Stale installs:** hosts keep a copy until the version changes. Likelihood 3 x impact 2, P2. M7 release automation
  bumps the version.
- **Generic command names** (`/audit`, `/polish`) can collide in Gemini CLI, which then prefixes them with the extension
  name. Likelihood 2 x impact 1, P3.

## Sources

Checked 2026-12-23: [Agent Skills specification](https://agentskills.io/specification),
[Claude Code plugin manifest](https://code.claude.com/docs/en/plugins-reference),
[marketplace reference](https://code.claude.com/docs/en/plugins/marketplace-reference),
[Codex plugins](https://developers.openai.com/plugins/build/plugins),
[Codex skills](https://learn.chatgpt.com/docs/build-skills),
[Agent Plugins specification](https://agent-plugins.org/specification),
[Gemini CLI extensions](https://geminicli.com/docs/extensions/reference/),
[Antigravity plugins](https://antigravity.google/docs/plugins?tab=cli),
[Antigravity migration](https://antigravity.google/docs/cli/gcli-migration),
[Cursor rules](https://docs.grok.com/build/agents-window/rules),
[Cursor skills](https://docs.grok.com/build/agents-window/skills),
[Devin rules](https://docs.devin.ai/desktop/cascade/memories),
[skills CLI](https://github.com/vercel-labs/skills).
