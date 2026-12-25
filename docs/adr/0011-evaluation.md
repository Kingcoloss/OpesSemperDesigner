# ADR-0011: Evaluate the skill with `claude plugin eval` and a blind reviewer

- Status: Proposed
- Date: 2026-12-25
- Refs: project instructions A3.12, A3.13, A5.35, B5.8; ADR-0007, ADR-0008; milestone M7

## Context

B5.8 asks for evaluation prompts (domain x platform), before and after screenshots, and scanner findings with and without
the skill. Until now nobody had compared the plugin with no plugin at all.

### Acceptance criteria

1. One suite covers at least six domains and four platforms, plus prompt injection, a request that is not design work, and
   the two slash commands that have never run against a model (`shape`, `critique`).
2. The same prompt runs with and without the plugin in isolated sessions, with no personal settings.
3. The score of a page comes from a reviewer that does not know which arm made it.
4. The summary records test set, date, models and results, and never hides a failed, partial or unscored run.
5. No model call in CI; every step that calls a model has a spending cap.

## Options considered

| Option                                               | For                                                  | Against                                                           |
| ---------------------------------------------------- | ---------------------------------------------------- | ----------------------------------------------------------------- |
| **`claude plugin eval` plus our own page measuring** | Isolated sessions and the baseline arm already exist | Claude Code only; its graders cannot see a rendered page          |
| Our own runner over `claude -p`                      | Full control                                         | Rebuilds isolation, baseline and cost cap that the host maintains |
| A provider API with our own agent loop               | Works for every provider                             | Needs keys and an agent; tests something users do not install     |

## Decision

1. Cases live in `evals/` in the format of `claude plugin eval`. Free graders check facts (a file, a pattern); a judge
   model is used only where the question is about meaning, such as invented proof.
2. `scripts/eval/main.ts` copies the page of each run, runs `opessemper-critique packet` on it through a loopback server
   (so that pages built by a script render), and gets one review per page from `claude -p` with no settings, no plugin and
   only the Read tool.
3. DESIGN.md stays out of the packet in both arms, and the finding for a missing contract is left out of the counts.
   Otherwise the arm without the plugin would lose points for a file it was never asked for.
4. The suite is a development tool. It is not part of the published package.
5. The repository validator that B5.8 mentions is the test suite: `tests/skill`, `tests/packaging` and `tests/eval` check
   the skill, the manifests and the cases on every pull request.

## Consequences and risks for the final risk register

- **We mark our own work.** The rubric and the skill share their rules, so the score can rise without a better design.
  The screenshots are kept next to the numbers for a person to judge. Likelihood 4 x impact 3, P1.
- **Small samples** can show a difference that is noise. The summary shows the runs behind each number. Likelihood 4 x
  impact 2, P2.
- **Generated pages run scripts in our browser.** Loopback only, other hosts blocked. Likelihood 2 x impact 3, P2.
- Other agents (Codex, Gemini CLI, Antigravity) are not evaluated.
