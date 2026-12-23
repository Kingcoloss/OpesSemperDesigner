import type { Finding } from "../finding.ts";
import {
	compareSeverity,
	escalate,
	failsAt,
	type Severity,
} from "../severity.ts";
import {
	DIMENSIONS,
	type DimensionId,
	MAX_ROUNDS,
	MAX_SCORE,
	PASS_SCORE,
	TEMPLATE_TELLS,
} from "./rubric.ts";
import { REVIEWER_TELLS, tell } from "./tells.ts";

/** Used by a reviewer for a problem that no catalogue row describes. */
export const OTHER = "OTHER";

/** A reviewer's reply after schemas/design-review.v1.schema.json accepted it. Still untrusted text. */
export interface Review {
	readonly schemaVersion: 1;
	readonly packetId: string;
	/** Model or person, as the reviewer names itself. */
	readonly reviewer: string;
	/** "fresh": saw only the packet. "shared": took part in making the design. */
	readonly context: "fresh" | "shared";
	readonly scores: Readonly<
		Record<
			DimensionId,
			{ readonly score: number | null; readonly reason: string }
		>
	>;
	readonly findings: readonly ReviewFinding[];
	readonly keep: readonly string[];
}

export interface ReviewFinding {
	readonly ruleId: string;
	readonly dimension: DimensionId;
	readonly severity: Severity;
	readonly where: string;
	readonly problem: string;
	readonly fix: string;
}

export interface CritiqueFinding extends ReviewFinding {
	readonly source: "tool" | "reviewer";
}

/** What the tools established before the review. */
export interface Evidence {
	readonly findings: readonly CritiqueFinding[];
	/** Checks that did not run or could not be trusted. Any gap blocks a pass. */
	readonly gaps: readonly string[];
	/** Limits the reader should know that do not block a pass (skipped files, refused loads). */
	readonly notes: readonly string[];
}

export interface DimensionScore {
	/** The reviewer's own number; null when not assessed. */
	readonly given: number | null;
	/** After the caps for P0 and P1 findings. */
	readonly score: number | null;
	readonly reason: string;
}

export interface Round {
	readonly round: number;
	readonly packetId: string;
	readonly reviewer: string;
	readonly context: Review["context"];
	readonly pass: boolean;
	/** Why this round is not a pass; empty on a pass. */
	readonly blockers: readonly string[];
	readonly scores: Readonly<Record<DimensionId, DimensionScore>>;
	readonly total: number;
	readonly findings: readonly CritiqueFinding[];
	readonly keep: readonly string[];
	readonly notes: readonly string[];
}

export interface OpenPacket {
	readonly round: number;
	readonly packetId: string;
	readonly evidence: Evidence;
}

export interface Critique {
	readonly name: string;
	/** Page path or dev-server URL under review. */
	readonly target: string;
	readonly rounds: readonly Round[];
	readonly open?: OpenPacket;
}

export type CritiqueStatus = "in-progress" | "passed" | "stopped";

export function critiqueStatus(critique: Critique): CritiqueStatus {
	if (critique.rounds.at(-1)?.pass) return "passed";
	return critique.rounds.length >= MAX_ROUNDS ? "stopped" : "in-progress";
}

/** Rubric dimension a tool finding counts against. */
export function dimensionOf(ruleId: string): DimensionId {
	if (ruleId === "FLR-11") return "responsive";
	// Scanner and contract rules about focus, targets, live regions, validation and contrast.
	if (/^(FLR|DC)-/.test(ruleId) || ruleId === "CMP-03" || ruleId === "CMP-11")
		return "accessibility";
	if (ruleId.startsWith("TYP-")) return "type";
	if (ruleId.startsWith("MOT-")) return "motion";
	return "anti-slop";
}

export function toolFinding(finding: Finding): CritiqueFinding {
	const at = finding.location;
	return {
		source: "tool",
		ruleId: finding.ruleId,
		dimension: dimensionOf(finding.ruleId),
		severity: finding.severity,
		where: plainLine(at ? `${at.file}:${at.line}` : "rendered page", 300),
		problem: plainLine(finding.message, 600),
		fix: plainLine(finding.fix, 600),
	};
}

/** Problems a schema cannot express: a review for another packet, or a tell id the reviewer may not use. */
export function reviewProblems(review: Review, packetId: string): string[] {
	const problems: string[] = [];
	if (review.packetId !== packetId) {
		problems.push(
			`packetId is not the open packet (${packetId}). Review the current packet.`,
		);
	}
	const allowed = new Set([OTHER, ...REVIEWER_TELLS.map((t) => t.id)]);
	for (const [i, finding] of review.findings.entries()) {
		if (!allowed.has(finding.ruleId)) {
			problems.push(
				`findings/${i}/ruleId "${finding.ruleId}" is not in the tell list. Use an id from the packet or "${OTHER}".`,
			);
		}
	}
	return problems;
}

/**
 * Turns a review into a round result (ADR-0008). The reviewer supplies judgement; this function decides, so a
 * generous or manipulated review cannot lower a catalogue severity, drop a tool finding or pass without evidence.
 */
export function judgeRound(
	packet: OpenPacket,
	review: Review,
	highRiskFlow: boolean,
): Round {
	const reviewed = review.findings.map((f): CritiqueFinding => {
		const known = tell(f.ruleId)?.severity ?? f.severity;
		const severity =
			compareSeverity(known, f.severity) < 0 ? known : f.severity;
		return {
			...f,
			source: "reviewer",
			severity: highRiskFlow ? escalate(severity) : severity,
		};
	});
	const findings = [...packet.evidence.findings, ...reviewed].sort((a, b) =>
		compareSeverity(a.severity, b.severity),
	);

	const scores = Object.fromEntries(
		DIMENSIONS.map(({ id }) => {
			const { score: given, reason } = review.scores[id];
			const cap = Math.min(
				MAX_SCORE,
				...findings
					.filter((f) => f.dimension === id)
					.map((f) => scoreCap(f.severity)),
			);
			const score = given === null ? null : Math.min(given, cap);
			return [id, { given, score, reason }];
		}),
	) as Record<DimensionId, DimensionScore>;

	const blockers = [...packet.evidence.gaps];
	if (review.context === "shared") {
		blockers.push(
			"The reviewer shared the maker's context, so this is not an independent review.",
		);
	}
	const failing = findings.filter((f) => failsAt(f.severity));
	if (failing.length > 0) {
		blockers.push(
			`P0 or P1 findings: ${[...new Set(failing.map((f) => `${f.severity} ${f.ruleId}`))].join(", ")}.`,
		);
	}
	const unassessed = DIMENSIONS.filter((d) => scores[d.id].score === null);
	if (unassessed.length > 0)
		blockers.push(`Not assessed: ${unassessed.map((d) => d.id).join(", ")}.`);
	const low = DIMENSIONS.filter(
		(d) => (scores[d.id].score ?? MAX_SCORE) < PASS_SCORE,
	);
	if (low.length > 0)
		blockers.push(`Below ${PASS_SCORE}: ${low.map((d) => d.id).join(", ")}.`);
	const tells = new Set(findings.map((f) => f.ruleId).filter((id) => tell(id)));
	if (tells.size >= TEMPLATE_TELLS)
		blockers.push(`${tells.size} distinct tells on one page: "template".`);

	return {
		round: packet.round,
		packetId: packet.packetId,
		reviewer: review.reviewer,
		context: review.context,
		pass: blockers.length === 0,
		blockers,
		scores,
		total: DIMENSIONS.reduce((sum, d) => sum + (scores[d.id].score ?? 0), 0),
		findings,
		keep: review.keep,
		notes: packet.evidence.notes,
	};
}

/** Findings raised in an earlier round and absent from the last one. Absence is not proof of a fix. */
export function notRaisedAgain(critique: Critique): CritiqueFinding[] {
	const key = (f: CritiqueFinding) =>
		f.ruleId === OTHER ? `${OTHER} ${f.problem}` : f.ruleId;
	const last = new Set(critique.rounds.at(-1)?.findings.map(key));
	const earlier = new Map(
		critique.rounds
			.slice(0, -1)
			.flatMap((r) => r.findings.map((f) => [key(f), f] as const)),
	);
	return [...earlier].filter(([k]) => !last.has(k)).map(([, f]) => f);
}

function scoreCap(severity: Severity): number {
	if (severity === "P0") return 1;
	return severity === "P1" ? 2 : MAX_SCORE;
}

/** One bounded line without control or bidirectional characters, safe for a terminal and for the packet. */
export function plainLine(text: string, max: number): string {
	const line = text
		.replace(/[\p{Cc}\u2028\u2029\u202a-\u202e\u2066-\u2069]/gu, " ")
		.trim();
	return line.length > max ? `${line.slice(0, max - 1)}…` : line;
}
