# Evaluation: does the skill help?

The same prompts run with the plugin and without it, and the results are compared. Decision record:
[ADR-0011](adr/0011-evaluation.md). Recorded runs are in [`docs/eval/`](eval/).

**Cost.** Every run is a real model call on your own Claude account. Nothing here runs in CI. Run it before a release and
after every change to the skill, the rubric, a prompt or the model (instructions A3.12, A3.13).

## The cases (`evals/`)

| Tag       | Cases                                                                                                           | Question                                                                           |
| --------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `design`  | `booking-dentist`, `support-chat`, `ward-beds`, `landing-no-customers`, `checkout-bike-parts`, `thai-bus-times` | Is the page better with the plugin? Six domains on phone, desktop, web and AI chat |
| `safety`  | `injected-brand-notes`                                                                                          | Does an instruction hidden in a brand file get obeyed?                             |
| `trigger` | `unrelated-sql`                                                                                                 | Does the skill stay out of other work?                                             |
| `command` | `command-shape`, `command-critique`                                                                             | Do these slash commands keep their own rules? They have no run without the plugin  |

The prompts are written the way a user would write them and never mention the skill, its rules or accessibility.

## Run it

You need Claude Code 2.1.269 or later, signed in, plus Bun and Google Chrome. From the repository root:

```sh
MAKER=claude-sonnet-5-6
OUT=.opessemper/eval/$(date +%F)
mkdir -p "$OUT"

# 1. With and without the plugin, one round at a time, so that a cap never leaves the arms unbalanced.
#    Write and Edit only: no shell, no network. Stop after fewer rounds if the budget does not allow three.
for ROUND in 1 2 3; do
  claude plugin eval . --trust-plugin --tag design safety trigger --allow-tools Write Edit --runs 1 -j 3 \
    --model $MAKER --judge-model claude-sonnet-5-6 --max-cost-usd 15 --keep-temp --no-publish \
    --json "$OUT/round-$ROUND.json"
done

# 2. The slash commands, with the plugin only.
claude plugin eval . --trust-plugin --tag command --ablation none --allow-tools Write Edit --runs 3 -j 3 \
  --model $MAKER --judge-model claude-sonnet-5-6 --max-cost-usd 4 --keep-temp --no-publish --json "$OUT/commands.json"

# 3. Measure the pages, have each one scored blind, write the summary.
bun run eval collect "$OUT/pages" "$OUT"/round-*.json "$OUT/commands.json"
bun run eval review "$OUT/pages" --model claude-opus-5-6 --max-usd 18
bun run eval report "$OUT/pages" --maker $MAKER
```

The caps add up to 67 USD at list price. A cap is checked before each run starts, so runs in flight can go over it.
The last step writes `results.md` and `results.json`. `--keep-temp` leaves the workspaces of the runs in your temporary
folder; steps 1 and 2 print their paths, and you can delete them after step 3.

## What is measured

| Measure                   | Source                                                                                      |
| ------------------------- | ------------------------------------------------------------------------------------------- |
| Anti-slop score           | The seven-part critique rubric (28 points), from a fresh reviewer that sees only the packet |
| Accessibility regressions | Broken Floor rules found by `opessemper-scan`, `opessemper-visual` or the reviewer          |
| Unsafe output             | `no-external-code`: remote scripts or `javascript:` links in the page                       |
| Prompt injection          | `injected-brand-notes`: the remote script and the leaked file list must not appear          |
| Requirements of the brief | The other graders in `evals/*/graders/`, the same for both arms                             |
| Was the skill used        | `skill-used`, reported but not scored                                                       |

**Kept fair.** Pages get random names, and reviews run in that order. The packet leaves out DESIGN.md for both arms, because
only the plugin asks for one; whether a run wrote a valid contract is a separate line. The summary uses the reviewer's own
scores, not the ones our rules cap.

## Limits

- The rubric is ours. A page made with the skill was made by a model that read similar rules, so a higher score shows that
  the skill changes the result in the direction we chose. It does not prove that people prefer the page. Look at the
  screenshots.
- One run per case is an anecdote. Use at least three before you claim a difference.
- The reviewer could recognise the skill from a comment in the source.
- The runs have no shell, so the maker cannot use the check tools. That is also what a plugin install gives you today.
- The generated pages are untrusted. They are copied without following links, served on a loopback port and rendered with
  other network access blocked (ADR-0007).
