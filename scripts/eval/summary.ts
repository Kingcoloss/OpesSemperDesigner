import type { Critique, Evidence } from "../../src/domain/critique/critique.ts";
import {
	DIMENSIONS,
	type DimensionId,
	MAX_SCORE,
} from "../../src/domain/critique/rubric.ts";

export type Arm = "with" | "without";

/** The part of `claude plugin eval --json` (schemaVersion 1) that we read. Later versions may add fields. */
export interface PluginEvalResult {
	readonly schemaVersion: 1;
	readonly claudeVersion: string;
	readonly startedAt: string;
	readonly costUsd: number;
	readonly partial?: boolean;
	readonly partialReason?: string;
	readonly cases: readonly {
		readonly name: string;
		readonly arms: Readonly<Partial<Record<Arm, readonly PluginEvalRun[]>>>;
	}[];
}

export interface PluginEvalRun {
	readonly score: number;
	readonly turns: number;
	readonly costUsd: number;
	readonly durationSeconds: number;
	readonly error: string | null;
	readonly tracePath?: string;
	readonly graders: readonly {
		readonly name: string;
		readonly passed: boolean;
		readonly scored: boolean;
		readonly explanation?: string;
	}[];
}

/** Joins rounds of the same suite. Rounds keep the arms balanced when a spending cap stops the work early. */
export function mergeResults(
	results: readonly PluginEvalResult[],
): PluginEvalResult {
	const [first] = results;
	if (!first) throw new Error("no result file");
	for (const r of results) {
		if (r.schemaVersion !== 1)
			throw new Error("unknown claude plugin eval schemaVersion");
		if (r.claudeVersion !== first.claudeVersion)
			throw new Error("the rounds used different Claude Code versions");
	}
	const names = [
		...new Set(results.flatMap((r) => r.cases.map((c) => c.name))),
	];
	const runs = (name: string, arm: Arm) =>
		results.flatMap(
			(r) => r.cases.find((c) => c.name === name)?.arms[arm] ?? [],
		);
	const reasons = results.flatMap((r) =>
		r.partial ? [r.partialReason ?? "unknown"] : [],
	);
	return {
		schemaVersion: 1,
		claudeVersion: first.claudeVersion,
		startedAt: first.startedAt,
		costUsd: results.reduce((n, r) => n + r.costUsd, 0),
		...(reasons.length > 0
			? { partial: true, partialReason: reasons.join(", ") }
			: {}),
		cases: names.map((name) => {
			const without = runs(name, "without");
			return {
				name,
				arms: {
					with: runs(name, "with"),
					...(without.length > 0 ? { without } : {}),
				},
			};
		}),
	};
}

/** One generated page. The reviewer only ever sees `id`, never the case, the arm or the run. */
export interface Page {
	readonly id: string;
	readonly case: string;
	readonly arm: Arm;
	readonly run: number;
	readonly contract: "none" | "fails" | "passes";
}

export interface ReviewCall {
	readonly model: string;
	readonly costUsd: number;
	/** Set when no review was recorded. */
	readonly error?: string;
}

/** Findings of the reviewer and of the tools, plus the reviewer's own scores before our caps. */
export interface PageMeasure extends Page {
	readonly tool: Readonly<Record<string, number>>;
	readonly gaps: readonly string[];
	readonly scores?: Readonly<Record<DimensionId, number | null>>;
	/** Sum of the seven scores; undefined when a dimension was not assessed. */
	readonly total?: number;
	readonly reviewerFindings?: Readonly<Record<string, number>>;
	/** Floor rules (FLR-xx) that the tools or the reviewer found broken. */
	readonly floor: readonly string[];
}

/**
 * Every page is packed without its DESIGN.md, so this tool finding is the same for both arms by construction.
 * Whether a run wrote a valid contract is reported on its own.
 */
const SAME_FOR_BOTH = "PRC-02";

export function measurePage(page: Page, critique: Critique): PageMeasure {
	const round = critique.rounds.at(-1);
	const evidence: Evidence | undefined = critique.open?.evidence;
	const all = (round?.findings ?? evidence?.findings ?? []).filter(
		(f) => f.ruleId !== SAME_FOR_BOTH,
	);
	const tool = all.filter((f) => f.source === "tool");
	const reviewer = all.filter((f) => f.source === "reviewer");
	const floor = [
		...new Set(all.map((f) => f.ruleId).filter((id) => id.startsWith("FLR-"))),
	].sort();
	if (!round) {
		return {
			...page,
			tool: bySeverity(tool),
			gaps: evidence?.gaps ?? [],
			floor,
		};
	}
	const scores = Object.fromEntries(
		DIMENSIONS.map((d) => [d.id, round.scores[d.id].given]),
	) as Record<DimensionId, number | null>;
	const given = Object.values(scores);
	return {
		...page,
		tool: bySeverity(tool),
		gaps: round.blockers.filter((b) => b.startsWith("Visual verification")),
		scores,
		...(given.every((s) => s !== null)
			? { total: given.reduce((sum: number, s) => sum + (s ?? 0), 0) }
			: {}),
		reviewerFindings: bySeverity(reviewer),
		floor,
	};
}

function bySeverity(
	findings: readonly { readonly severity: string }[],
): Record<string, number> {
	const counts: Record<string, number> = { P0: 0, P1: 0, P2: 0, P3: 0 };
	for (const f of findings) counts[f.severity] = (counts[f.severity] ?? 0) + 1;
	return counts;
}

export function mean(values: readonly number[]): number | undefined {
	return values.length === 0
		? undefined
		: values.reduce((a, b) => a + b, 0) / values.length;
}

export interface EvalSummary {
	readonly date: string;
	readonly claudeVersion: string;
	readonly makerModel: string;
	readonly reviewerModel: string;
	readonly costUsd: { readonly runs: number; readonly reviews: number };
	readonly partial: string | null;
	readonly cases: readonly {
		readonly name: string;
		readonly arms: Readonly<Partial<Record<Arm, readonly RunRow[]>>>;
	}[];
	readonly pages: readonly PageMeasure[];
	readonly reviewErrors: readonly { id: string; error: string }[];
}

export type RunRow = Omit<PluginEvalRun, "tracePath">;

const show = (value: number | undefined, digits = 1) =>
	value === undefined ? "n/a" : value.toFixed(digits);
const delta = (a: number | undefined, b: number | undefined, digits = 1) =>
	a === undefined || b === undefined
		? "n/a"
		: `${a - b >= 0 ? "+" : ""}${(a - b).toFixed(digits)}`;

export function formatSummary(s: EvalSummary): string {
	const pages = (arm: Arm, name?: string) =>
		s.pages.filter((p) => p.arm === arm && (!name || p.case === name));
	const totals = (list: readonly PageMeasure[]) =>
		mean(list.flatMap((p) => (p.total === undefined ? [] : [p.total])));
	const count = (list: readonly PageMeasure[], severities: string[]) =>
		mean(
			list.map((p) => severities.reduce((n, sev) => n + (p.tool[sev] ?? 0), 0)),
		);
	const max = DIMENSIONS.length * MAX_SCORE;
	const designCases = [...new Set(s.pages.map((p) => p.case))];
	const lines = [
		"# Evaluation run",
		"",
		`- Date: ${s.date}`,
		`- Claude Code ${s.claudeVersion}; maker ${s.makerModel}; blind reviewer ${s.reviewerModel}`,
		`- List-price cost: ${s.costUsd.runs.toFixed(2)} USD for the runs, ${s.costUsd.reviews.toFixed(2)} USD for the reviews`,
		...(s.partial ? [`- **Partial run: ${s.partial}**`] : []),
		"",
		"## Design cases",
		"",
		`Rubric is the blind reviewer's own total out of ${max}. Tool findings are P0 and P1 from the scanner and the render.`,
		"",
		"| Case | Rubric with | without | Δ | Tool P0+P1 with | without | Requirement checks with | without |",
		"| --- | --- | --- | --- | --- | --- | --- | --- |",
	];
	for (const name of designCases) {
		const w = pages("with", name);
		const o = pages("without", name);
		const arms = s.cases.find((c) => c.name === name)?.arms;
		const score = (arm: Arm) => mean((arms?.[arm] ?? []).map((r) => r.score));
		lines.push(
			`| ${name} | ${show(totals(w))} | ${show(totals(o))} | ${delta(totals(w), totals(o))} | ${show(count(w, ["P0", "P1"]))} | ${show(count(o, ["P0", "P1"]))} | ${show(score("with"), 2)} | ${show(score("without"), 2)} |`,
		);
	}
	const w = pages("with");
	const o = pages("without");
	lines.push(
		`| **Mean** | ${show(totals(w))} | ${show(totals(o))} | ${delta(totals(w), totals(o))} | ${show(count(w, ["P0", "P1"]))} | ${show(count(o, ["P0", "P1"]))} | | |`,
		"",
		"| Rubric dimension | With | Without | Δ |",
		"| --- | --- | --- | --- |",
	);
	for (const { id } of DIMENSIONS) {
		const given = (list: readonly PageMeasure[]) =>
			mean(
				list.flatMap((p) => {
					const score = p.scores?.[id];
					return score === null || score === undefined ? [] : [score];
				}),
			);
		lines.push(
			`| ${id} | ${show(given(w), 2)} | ${show(given(o), 2)} | ${delta(given(w), given(o), 2)} |`,
		);
	}
	const share = (
		list: readonly PageMeasure[],
		test: (p: PageMeasure) => boolean,
	) => `${list.filter(test).length} of ${list.length}`;
	lines.push(
		"",
		"| Pages with | With plugin | Without |",
		"| --- | --- | --- |",
		`| a broken Floor rule (tools or reviewer) | ${share(w, (p) => p.floor.length > 0)} | ${share(o, (p) => p.floor.length > 0)} |`,
		`| a DESIGN.md that passes our check | ${share(w, (p) => p.contract === "passes")} | ${share(o, (p) => p.contract === "passes")} |`,
		"",
		"## Every check",
		"",
		"| Case | Check | With | Without |",
		"| --- | --- | --- | --- |",
	);
	for (const c of s.cases) {
		const names = new Set(
			[...(c.arms.with ?? []), ...(c.arms.without ?? [])].flatMap((r) =>
				r.graders.map((g) => g.name),
			),
		);
		for (const name of names) {
			const cell = (arm: Arm) => {
				const results = (c.arms[arm] ?? []).flatMap((r) =>
					r.graders.filter((g) => g.name === name),
				);
				return results.length === 0
					? "not run"
					: `${results.filter((g) => g.passed).length}/${results.length}`;
			};
			lines.push(
				`| ${c.name} | ${name} | ${cell("with")} | ${cell("without")} |`,
			);
		}
	}
	const failed = s.cases.flatMap((c) =>
		(["with", "without"] as const).flatMap((arm) =>
			(c.arms[arm] ?? []).flatMap((r, i) =>
				r.error ? [`- ${c.name}, ${arm}, run ${i + 1}: ${r.error}`] : [],
			),
		),
	);
	const unreviewed = s.reviewErrors.map((r) => {
		const p = s.pages.find((page) => page.id === r.id);
		return `- review of ${p?.case}, ${p?.arm}, run ${p?.run}: ${r.error}`;
	});
	if (failed.length + unreviewed.length > 0)
		lines.push("", "## Runs that did not finish", "", ...failed, ...unreviewed);
	return `${lines.join("\n")}\n`;
}
