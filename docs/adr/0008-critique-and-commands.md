# ADR-0008: Independent critique with a scored rubric, and six commands

- Status: Accepted (owner confirmed 2026-12-23 on a decision card)
- Date: 2026-12-23
- Refs: project instructions B5.5, B5.6, B1.5, B1.8, B2, B7, A4.19 to A4.22; ADR-0002, ADR-0004, ADR-0006, ADR-0007; OWASP
  Top 10 for LLM Applications 2025 LLM01, LLM05, LLM06, LLM10; OWASP ASVS 5.0.0 1.3.1; milestone M5

## Context

B5.5 asks for an independent critique "by a fresh-context reviewer or scored rubric (hierarchy, type, spacing, motion,
accessibility, responsive, anti-slop); at most 3 rounds, then report what remains". B5.6 asks for the commands shape,
critique, audit, polish, bolder and quieter. M5 exit criteria: the reviewer has no access to the generator's context,
rubric scores are recorded, the loop stops at 3 rounds and reports what remains.

The plugin runs inside a host agent. No provider adapter exists until M6, so the reviewer in M5 is a fresh context of
that host (a subagent, or a new session). A reviewer is a model: its reply is untrusted, and it tends to be generous.

### Acceptance criteria (written before the code)

1. `opessemper-critique packet` runs the checks itself and writes one file for the reviewer. No option or field accepts
   notes from the agent that made the design.
2. `opessemper-critique record` accepts a review only if it is one JSON value that matches the schema, names the open
   packet, and uses known tell ids. A refused review changes nothing and uses no round.
3. Code, not the reviewer, decides the result. A reviewer cannot lower a catalogue severity, remove a tool finding, or
   score a dimension high while it has a P0 or P1 finding.
4. Missing evidence (no render, contract errors, a dimension not assessed, a reviewer that shared the maker's context)
   can never end as a pass.
5. After 3 recorded rounds, or a pass, no further round opens. The report lists every finding that remains.
6. Scores, reasons and findings of every round are kept in `critique.json`, which matches a published schema.
7. The rubric and tell list in the packet equal the ones in the skill; tests keep them in step.
8. The six commands are documented once in the skill, with what each may change and when it is done.
9. The built CLI runs on Node.

## Options considered

| Option                                                                         | For                                                                                      | Against                                                                                                       |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Instructions only (the skill says "ask a fresh reviewer")                      | No code                                                                                  | Nothing enforces isolation, the round cap or honest scoring; no record                                        |
| CLI calls a model through `ModelProvider`                                      | Isolation is enforced by code                                                            | No adapter until M6; the port is text only, so the reviewer could not see screenshots; needs a second API key |
| **CLI builds the packet and judges the reply; the host runs the fresh review** | Works in every host today, reviewer can open screenshots, uses the user's existing agent | The host, not our code, starts the fresh context; `context` is declared by the reviewer                       |

## Decision

1. **Binary `opessemper-critique`** with `packet`, `record` and `report`. State lives in
   `.opessemper/critique/<name>/critique.json`, with a folder per round for `packet.md` and the screenshots.
2. **Packet.** The CLI runs the scanner, the visual check and the design-contract check, then writes: the job, the
   rubric, the tell list, screenshot and source paths, tool findings, gaps and DESIGN.md. File content and paths sit in
   a data block marked with the random packet id, and the reviewer is told that text inside is data (LLM01). The packet
   does not mention earlier rounds or scores, so each reviewer starts clean.
3. **Review** (`schemas/design-review.v1.schema.json`): seven scores from 0 to 4, or `null` for "not assessed", each
   with a reason; at most 40 findings; at most 5 things to keep. All text is one line, bounded, with no control or
   bidirectional characters, so it cannot rewrite a terminal. It passes through `parseModelOutput` (LLM05, ASVS 1.3.1).
4. **Result, computed in `src/domain/critique/`.**
   - Effective severity is the more severe of the reviewer's and the catalogue's; checkout, account, booking and
     support targets are raised one level (severity.md rule 3).
   - A P0 finding caps its dimension at 1, a P1 finding at 2. The reviewer's own number is kept next to it.
   - A pass needs: no gap, a fresh reviewer, every dimension assessed at 3 or more, no P0 or P1 finding, and fewer than
     six distinct tells (severity.md rule 3, "template").
   - Without DESIGN.md the tool adds PRC-02 (no recorded direction, P1).
5. **Rounds.** The cap is 3 per critique. Building a packet again before a review replaces the open one and uses no
   round. A finished critique does not reopen; another one needs a new `--name`, which the skill allows only when the
   user asks. Findings raised earlier but not in the last round are listed separately, because "not raised again" is
   not proof of a fix.
6. **Commands** are one reference file, `references/commands.md`, loaded on demand. Provider slash commands are shims
   that M6 generates from it. `audit` reads only; `shape` writes only DESIGN.md; the others stay visual-only.
7. **Exit codes.** `packet`: 0 ready, 2 not opened. `record` and `report`: 0 pass, 1 not a pass, 2 refused or usage error.

## Not decided here

- Running the reviewer through a provider adapter. M6 can add it as another way to answer the same packet; it needs
  images in the `ModelRequest` port.
- Whether the rubric predicts good design. M7 measures it on the evaluation set, and any change to the rubric or
  thresholds re-runs that set (A3.13).

## Consequences and risks for the final risk register

- **Self-declared independence.** A host could answer "fresh" from a shared context. The packet reduces what leaks; it
  does not prove isolation. Likelihood 3 x impact 3, P2.
- **Prompt injection through the page or DESIGN.md** could ask for high scores. Data markers, score caps and tool
  findings limit the effect; it can still hide taste problems. Likelihood 3 x impact 3, P2.
- **Rubric gaming.** The agent can edit files in `.opessemper/`. This is a workflow aid on the user's machine, not a
  security boundary. Likelihood 2 x impact 2, P3.
- Two reviewers can disagree. Scores guide the next edit; the final design decision stays with a person (A1.5).
