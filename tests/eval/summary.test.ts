import { describe, expect, test } from "bun:test";
import {
	type EvalSummary,
	formatSummary,
	measurePage,
	mergeResults,
	type Page,
} from "../../scripts/eval/summary.ts";
import type {
	Critique,
	CritiqueFinding,
	Round,
} from "../../src/domain/critique/critique.ts";
import {
	DIMENSIONS,
	type DimensionId,
} from "../../src/domain/critique/rubric.ts";

const page = (arm: Page["arm"]): Page => ({
	id: `p-${arm}`,
	case: "support-chat",
	arm,
	run: 1,
	contract: arm === "with" ? "passes" : "none",
});
const finding = (
	ruleId: string,
	severity: CritiqueFinding["severity"],
	source: CritiqueFinding["source"],
): CritiqueFinding => ({
	ruleId,
	dimension: "accessibility",
	severity,
	where: "x",
	problem: "x",
	fix: "x",
	source,
});
function critique(
	given: number | null,
	findings: readonly CritiqueFinding[],
): Critique {
	const scores = Object.fromEntries(
		DIMENSIONS.map((d) => [
			d.id,
			// The capped score differs on purpose: the summary must use the reviewer's own number.
			{ given, score: given === null ? null : 0, reason: "x" },
		]),
	) as Round["scores"];
	return {
		name: "page",
		target: "http://127.0.0.1:1/",
		rounds: [
			{
				round: 1,
				packetId: "x",
				reviewer: "x",
				context: "fresh",
				pass: false,
				blockers: [],
				scores,
				total: 0,
				findings,
				keep: [],
				notes: [],
			},
		],
	};
}

describe("mergeResults", () => {
	const round = (score: number, partial = false) => ({
		schemaVersion: 1 as const,
		claudeVersion: "2.1.358",
		startedAt: "2026-12-25T00:00:00Z",
		costUsd: 2,
		...(partial ? { partial, partialReason: "cost_ceiling" } : {}),
		cases: [
			{
				name: "support-chat",
				arms: {
					with: [
						{
							score,
							turns: 1,
							costUsd: 1,
							durationSeconds: 1,
							error: null,
							graders: [],
						},
					],
				},
			},
		],
	});

	test("joins the runs of every round and adds the cost", () => {
		const merged = mergeResults([round(1), round(0, true)]);
		expect(merged.cases[0]?.arms.with?.map((r) => r.score)).toEqual([1, 0]);
		expect(merged.cases[0]?.arms.without).toBeUndefined();
		expect(merged.costUsd).toBe(4);
		expect(merged.partialReason).toBe("cost_ceiling");
	});

	test("refuses rounds of different Claude Code versions", () => {
		expect(() =>
			mergeResults([round(1), { ...round(1), claudeVersion: "3.0.0" }]),
		).toThrow("different Claude Code versions");
	});
});

describe("measurePage", () => {
	test("uses the reviewer's own scores and separates tool from reviewer findings", () => {
		const m = measurePage(
			page("with"),
			critique(3, [
				finding("FLR-02", "P0", "tool"),
				finding("TYP-01", "P1", "reviewer"),
			]),
		);
		expect(m.total).toBe(21);
		expect(m.tool).toEqual({ P0: 1, P1: 0, P2: 0, P3: 0 });
		expect(m.reviewerFindings).toEqual({ P0: 0, P1: 1, P2: 0, P3: 0 });
		expect(m.floor).toEqual(["FLR-02"]);
	});

	test("ignores the missing-contract finding that every page gets", () => {
		const m = measurePage(
			page("without"),
			critique(2, [finding("PRC-02", "P1", "tool")]),
		);
		expect(m.tool.P1).toBe(0);
	});

	test("gives no total when a dimension was not assessed", () => {
		expect(measurePage(page("with"), critique(null, [])).total).toBeUndefined();
	});

	test("keeps the tool findings of a page without a review", () => {
		const open: Critique = {
			name: "page",
			target: "x",
			rounds: [],
			open: {
				round: 1,
				packetId: "x",
				evidence: {
					findings: [finding("FLR-03", "P0", "tool")],
					gaps: ["Visual verification incomplete: no browser"],
					notes: [],
				},
			},
		};
		const m = measurePage(page("with"), open);
		expect(m.tool.P0).toBe(1);
		expect(m.gaps).toHaveLength(1);
		expect(m.total).toBeUndefined();
	});
});

describe("formatSummary", () => {
	const run = (passed: boolean, error: string | null = null) => ({
		score: passed ? 1 : 0,
		turns: 1,
		costUsd: 1,
		durationSeconds: 1,
		error,
		graders: [{ name: "stop-control", passed, scored: true }],
	});
	const summary: EvalSummary = {
		date: "2026-12-25",
		claudeVersion: "2.1.358",
		makerModel: "maker",
		reviewerModel: "reviewer",
		costUsd: { runs: 2, reviews: 1 },
		partial: "cost_ceiling",
		cases: [
			{
				name: "support-chat",
				arms: { with: [run(true)], without: [run(false, "timed out")] },
			},
		],
		pages: [
			measurePage(page("with"), critique(3, [])),
			measurePage(
				page("without"),
				critique(2, [finding("FLR-02", "P0", "tool")]),
			),
		],
		reviewErrors: [],
	};
	const text = formatSummary(summary);

	test("shows both arms and the difference", () => {
		expect(text).toContain(
			"| support-chat | 21.0 | 14.0 | +7.0 | 0.0 | 1.0 | 1.00 | 0.00 |",
		);
		expect(text).toContain("| support-chat | stop-control | 1/1 | 0/1 |");
	});

	test("never hides a partial suite or a failed run", () => {
		expect(text).toContain("Partial run: cost_ceiling");
		expect(text).toContain("support-chat, without, run 1: timed out");
	});

	test("shows n/a, not a number, when nothing was scored", () => {
		const none = formatSummary({
			...summary,
			pages: [
				measurePage(page("with"), critique(null, [])),
				measurePage(page("without"), critique(2, [])),
			],
		});
		expect(none).toContain("| support-chat | n/a | 14.0 | n/a |");
	});

	test("lists every rubric dimension", () => {
		for (const id of DIMENSIONS.map((d) => d.id) satisfies DimensionId[])
			expect(text).toContain(`| ${id} | 3.00 | 2.00 | +1.00 |`);
	});
});
