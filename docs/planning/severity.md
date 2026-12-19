# Severity definition

Status date: 2026-12-19. One scale, **P0 to P3**, used for three things so they can be compared:
design-tell findings (scanner, critique, audit), the risk register, and incidents.
Implemented in [`src/domain/severity.ts`](../../src/domain/severity.ts); tests in `tests/unit/severity.test.ts`.

## Scale

| Level  | Name     | Design tell / finding (instructions B2, B4)                                                                                                                                                                                                                                                                                                     | Risk register band     | CI and release effect                               | Fix by                       |
| ------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- | --------------------------------------------------- | ---------------------------- |
| **P0** | Blocker  | Noticed by laypeople, or any **Floor** violation: WCAG 2.2 AA contrast fail, no visible focus, keyboard trap or no keyboard access, no reduced-motion support, broken form, broken mobile layout, invented facts (metrics, logos, testimonials), glass behind body text under 4.5:1, unsafe or unsanitized model output reaching HTML/CSS/shell | Score 15-25 (Critical) | Fails CI at any threshold; blocks merge and release | Before merge                 |
| **P1** | Major    | Noticed by designers: unrecorded **Reflex** default in a prominent place, AI surface without stop/regenerate/error state, hand-rolled modal/menu/combobox/tabs/date picker without a recorded reason, missing UI states, buried primary action, six or more stacked tells ("template" verdict)                                                  | Score 10-14 (High)     | Fails CI at the default threshold; blocks release   | Before release               |
| **P2** | Minor    | Polish: **Finish** judgement calls, spacing or rhythm drift, motion timing outside 120-180 ms, uniform gray borders                                                                                                                                                                                                                             | Score 5-9 (Medium)     | Reported as a warning; never fails CI by default    | Planned in a later milestone |
| **P3** | Advisory | Informational: watch-list items (WCAG 3/APCA, Interop results), suggestions, non-Baseline feature used correctly as progressive enhancement                                                                                                                                                                                                     | Score 1-4 (Low)        | Reported only                                       | Optional                     |

Rules:

1. A finding reports an unchosen default, not AI authorship. A choice recorded in the brief or DESIGN.md (ignore comment with reason) is not a finding.
2. Severity is about user impact, not effort. When unsure between two levels, pick the higher one and say why.
3. Escalation: six or more distinct tells on one page raise the page verdict to at least P1. Any finding in a highest-risk flow (checkout, account, booking, support) is raised one level, up to P0.
4. The CI threshold defaults to P1 (P0 and P1 fail). It can be tightened to P2, never loosened past P0.

## Risk register mapping

Risk score = likelihood (1-5) x impact (1-5). The band gives the severity in the table above.
Treatment is one of mitigate, transfer, avoid, accept; accepting a P0 or P1 risk needs the owner's written approval
with a review date.

| Likelihood / Impact | 1 Negligible | 2 Minor | 3 Moderate | 4 Major | 5 Severe |
| ------------------- | ------------ | ------- | ---------- | ------- | -------- |
| 5 Almost certain    | P2 (5)       | P1 (10) | P0 (15)    | P0 (20) | P0 (25)  |
| 4 Likely            | P3 (4)       | P2 (8)  | P1 (12)    | P0 (16) | P0 (20)  |
| 3 Possible          | P3 (3)       | P2 (6)  | P2 (9)     | P1 (12) | P0 (15)  |
| 2 Unlikely          | P3 (2)       | P3 (4)  | P2 (6)     | P2 (8)  | P1 (10)  |
| 1 Rare              | P3 (1)       | P3 (2)  | P3 (3)     | P3 (4)  | P2 (5)   |

## Incidents (security, privacy, release)

| Level | Example                                                                                                        | Response                                                                                      |
| ----- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| P0    | Leaked secret, malicious dependency in a release, personal-data breach (only if scope changes from local-only) | Start within 24 h; revoke/yank; PDPC notice within 72 h where it applies (instructions A5.34) |
| P1    | Exploitable vulnerability without known exploitation; a release that breaks a supported host                   | Fix or advisory before next release                                                           |
| P2    | Hardening gap, flaky CI control                                                                                | Next milestone                                                                                |
| P3    | Process note                                                                                                   | Log only                                                                                      |
