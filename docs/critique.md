# Independent critique: `opessemper-critique`

The agent that made a design is a poor judge of it. This tool gathers the evidence, hands it to a reviewer who did not
make the design, checks the reply and scores it. It allows 3 rounds, then reports what remains. Decision record:
[ADR-0008](adr/0008-critique-and-commands.md).

```sh
opessemper-critique packet page.html --source src              # generated HTML page
opessemper-critique packet --url http://localhost:5173/dashboard --source src   # running dev server
opessemper-critique record page review.json                    # score the reply, exit 0 only on a pass
opessemper-critique report page --format json                  # schema: schemas/critique-report.v1.schema.json
```

## One round

1. **`packet`** runs `opessemper-scan`, `opessemper-visual` and the DESIGN.md check, then writes
   `.opessemper/critique/<name>/round-N/packet.md` with the rubric, the tell list, the findings and the paths to open.
   `<name>` comes from the page or URL, or from `--name`.
2. **You (or your agent)** give only that file to a reviewer with a fresh context: a new subagent, or a new session.
   Add no notes. The reviewer must be able to open images. The packet lists every file you give with `--source`, also
   one the scanner cannot read, except symbolic links. It lists at most 200 paths, files you name one by one first.
3. **The reviewer** replies with one JSON object (`schemas/design-review.v1.schema.json`). Save it to a file.
4. **`record`** validates and scores it, and prints the next step. A reply that does not fit is refused with the
   reasons, and uses no round.

## Rubric

Seven dimensions, 0 to 4 each, 28 in total: hierarchy, type, spacing, motion, accessibility, responsive, anti-slop. The
full text is in [`references/rubric.md`](../skills/anti-slop-design/references/rubric.md). The rules on top:

- The reviewer can raise a severity from the [tell catalogue](../skills/anti-slop-design/references/tells.md), never
  lower it. Pages with checkout, account, booking or support in their path or URL are raised one level.
- A P0 finding caps its dimension at 1 and a P1 finding at 2. The report shows both numbers.
- Tool findings count too, and a reviewer cannot remove them.

**A pass needs all of these:** every dimension at 3 or more, no P0 or P1 finding, fewer than six distinct tells, screenshots
at all four widths, a readable DESIGN.md, and a reviewer that says it had a fresh context.

## Results and exit codes

| Command            | 0                                                       | 1                              | 2                                                                                |
| ------------------ | ------------------------------------------------------- | ------------------------------ | -------------------------------------------------------------------------------- |
| `packet`           | Packet ready. Lines "blocks a pass" name missing checks | not used                       | Not opened: usage error, unreadable file, 3 rounds used, or already passed       |
| `record`, `report` | Pass                                                    | Not a pass; the reasons follow | Review refused (nothing recorded), no such critique, damaged record, usage error |

After 3 rounds or a pass, the critique is closed. For another one, use a new `--name`; the skill allows the agent to do
that only when you ask. Building the packet again before a review replaces it and uses no round.

## Limits

- The tool cannot prove the reviewer's context was fresh. The reviewer declares it, and "shared" never passes.
- The score is a model's opinion within fixed rules. Whether it predicts good design is measured in M7.
- Text in the page or DESIGN.md may try to influence the reviewer. The packet marks it as data and tool findings still
  count, but read the findings yourself.
- The reviewer runs in your agent, under your provider's terms: DESIGN.md, screenshots and source go there.
- `.opessemper/` holds screenshots and design text. Add it to `.gitignore` unless you want to keep the record.
