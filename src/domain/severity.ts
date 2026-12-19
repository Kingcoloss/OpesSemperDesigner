/**
 * Severity scale shared by design-tell findings, the risk register and incidents.
 * Definition and rationale: docs/planning/severity.md.
 */
export const SEVERITIES = ["P0", "P1", "P2", "P3"] as const;
export type Severity = (typeof SEVERITIES)[number];

/** Default CI threshold: P0 and P1 fail the build. */
export const DEFAULT_FAIL_THRESHOLD: Severity = "P1";

export type RiskRating = 1 | 2 | 3 | 4 | 5;

const RANK: Record<Severity, number> = { P0: 0, P1: 1, P2: 2, P3: 3 };

/** Negative when `a` is more severe than `b`. */
export function compareSeverity(a: Severity, b: Severity): number {
	return RANK[a] - RANK[b];
}

/** True when a finding at `severity` must fail a run whose threshold is `threshold`. */
export function failsAt(
	severity: Severity,
	threshold: Severity = DEFAULT_FAIL_THRESHOLD,
): boolean {
	return compareSeverity(severity, threshold) <= 0;
}

/** Risk score (likelihood x impact) banded onto the same scale. */
export function severityFromRisk(
	likelihood: RiskRating,
	impact: RiskRating,
): Severity {
	const score = likelihood * impact;
	if (score >= 15) return "P0";
	if (score >= 10) return "P1";
	if (score >= 5) return "P2";
	return "P3";
}

/** One level more severe, capped at P0 (used for highest-risk flows). */
export function escalate(severity: Severity): Severity {
	return SEVERITIES[Math.max(RANK[severity] - 1, 0)] ?? "P0";
}
