import type {
	Evidence,
	OpenPacket,
	Review,
	ReviewFinding,
} from "../../src/domain/critique/critique.ts";
import {
	DIMENSIONS,
	type DimensionId,
} from "../../src/domain/critique/rubric.ts";

export const PACKET_ID = "11111111-2222-4333-8444-555555555555";

export const CLEAN: Evidence = { findings: [], gaps: [], notes: [] };

export function openPacket(evidence: Partial<Evidence> = {}): OpenPacket {
	return {
		round: 1,
		packetId: PACKET_ID,
		evidence: { ...CLEAN, ...evidence },
	};
}

/** A review that passes on clean evidence; override what the test is about. */
export function review(
	overrides: Partial<Omit<Review, "scores">> & {
		readonly scores?: Partial<Record<DimensionId, number | null>>;
	} = {},
): Review {
	const { scores, ...rest } = overrides;
	return {
		schemaVersion: 1,
		packetId: PACKET_ID,
		reviewer: "test reviewer",
		context: "fresh",
		findings: [],
		keep: [],
		...rest,
		scores: Object.fromEntries(
			DIMENSIONS.map(({ id }) => [
				id,
				{
					score: scores && id in scores ? (scores[id] ?? null) : 4,
					reason: `seen in ${id}`,
				},
			]),
		) as Review["scores"],
	};
}

export function finding(
	ruleId: string,
	overrides: Partial<ReviewFinding> = {},
): ReviewFinding {
	return {
		ruleId,
		dimension: "anti-slop",
		severity: "P3",
		where: "1280 px, first screen",
		problem: `problem ${ruleId}`,
		fix: "one change",
		...overrides,
	};
}
