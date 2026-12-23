# Install

One skill, [`anti-slop-design`](../skills/anti-slop-design/SKILL.md), packaged for several agents. Everything here
installs from this GitHub repository; nothing is published to a registry or marketplace. Provider formats were checked
against official documentation on 2026-12-23 and change often ([ADR-0009](adr/0009-multi-provider-packaging.md)).

**Privacy.** The plugin has no server, telemetry or stored data. Your agent sends your prompts and files to the model
provider you already use, under your own account and that provider's terms.

**Trust.** A skill runs with your agent's permissions. Read it before you install it, here or in any other project.

## Pick your agent

| Agent                                          | Install                                                                                                                 | Run a command                                                         |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Claude Code                                    | `claude plugin marketplace add Kingcoloss/OpesSemperDesigner`<br>`claude plugin install opessemper-designer@opessemper` | `/opessemper-designer:polish page.html`                               |
| Codex                                          | `codex plugin marketplace add Kingcoloss/OpesSemperDesigner`<br>`codex plugin add opessemper-designer@opessemper`       | type `$`, pick `anti-slop-design`, then "polish page.html"            |
| Gemini CLI                                     | `gemini extensions install https://github.com/Kingcoloss/OpesSemperDesigner`                                            | `/polish page.html`                                                   |
| Antigravity                                    | `agy plugin install https://github.com/Kingcoloss/OpesSemperDesigner`                                                   | ask by name: "polish page.html"                                       |
| Cursor, Devin Desktop (Windsurf), other agents | `npx skills add Kingcoloss/OpesSemperDesigner`                                                                          | `/anti-slop-design polish page.html` in Cursor; elsewhere ask by name |

The six commands are `shape`, `critique`, `audit`, `polish`, `bolder` and `quieter`
([what each may change](../skills/anti-slop-design/references/commands.md)). In every agent you can also just ask for
one in your own words.

Notes:

- **Gemini CLI** stopped serving Google AI Pro, Ultra and free individual accounts on 18 June 2026
  ([Google's notice](https://developers.googleblog.com/an-important-update-transitioning-gemini-cli-to-antigravity-cli/)).
  It still works with an enterprise licence or a paid API key. Antigravity is its successor.
- **`npx skills add`** is a third-party tool ([vercel-labs/skills](https://github.com/vercel-labs/skills)). It needs
  Node 22.20 or later and sends anonymous usage data unless you set `DISABLE_TELEMETRY=1`.
- **Updates.** Claude Code and Codex keep the installed copy until the plugin's version number changes. Before the first
  release, remove and install again to get newer files.

## Optional: rules in your project

Agents load the skill when the request matches its description. To remind them in one project, copy what your agent reads
from [`shims/project/`](../shims/project/). Each file only points to the skill, so the skill must be installed.

| Agent                                                      | Copy into your project                          |
| ---------------------------------------------------------- | ----------------------------------------------- |
| Codex, Antigravity, Devin and others that read `AGENTS.md` | `AGENTS.md` (append it if you already have one) |
| Cursor                                                     | `.cursor/rules/anti-slop-design.mdc`            |
| Devin Desktop                                              | `.devin/rules/anti-slop-design.md`              |
| Windsurf (older; Devin Desktop still imports it)           | `.windsurfrules`                                |
| Gemini CLI, skill installed without the extension          | `.gemini/commands/*.toml`                       |

## The check tools

The skill works without them, but `opessemper-design`, `opessemper-scan`, `opessemper-visual` and
`opessemper-critique` are separate programs and no install route above adds them. They need Bun 1.2+ and Node 20+:

```sh
git clone https://github.com/Kingcoloss/OpesSemperDesigner
cd OpesSemperDesigner
bun install && bun run build
npm link
```

Without them the agent has to report those checks as not run.
