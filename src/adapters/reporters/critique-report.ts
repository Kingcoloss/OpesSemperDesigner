import type {
	JsonSchema,
	SchemaValidator,
} from "../../application/ports/schema-validator.ts";
import {
	type Critique,
	critiqueStatus,
	notRaisedAgain,
} from "../../domain/critique/critique.ts";
import {
	DIMENSIONS,
	MAX_ROUNDS,
	MAX_SCORE,
} from "../../domain/critique/rubric.ts";
import { CRITIQUE_TOOL } from "./tool.ts";

const MAX_TOTAL = DIMENSIONS.length * MAX_SCORE;

/** The stored record and the JSON report; shape fixed by schemas/critique-report.v1.schema.json. */
export function toCritiqueJson(critique: Critique): unknown {
	return {
		schemaVersion: 1,
		tool: { name: CRITIQUE_TOOL.name, version: CRITIQUE_TOOL.version },
		name: critique.name,
		target: critique.target,
		status: critiqueStatus(critique),
		rounds: critique.rounds,
		...(critique.open ? { open: critique.open } : {}),
	};
}

/** Reads a stored record; undefined when it is not one this version wrote. */
export function parseCritiqueJson(
	text: string,
	schema: JsonSchema,
	validator: SchemaValidator,
): Critique | undefined {
	let value: unknown;
	try {
		value = JSON.parse(text);
	} catch {
		return undefined;
	}
	if (!validator.validate(schema, value).ok) return undefined;
	const { name, target, rounds, open } = value as Critique;
	return { name, target, rounds, ...(open ? { open } : {}) };
}

export function formatCritiqueText(critique: Critique): string {
	const status = critiqueStatus(critique);
	const last = critique.rounds.at(-1);
	if (!last) {
		return `${critique.name}: no review recorded yet. The packet for round 1 is waiting for a reviewer.`;
	}
	const lines = [
		`${critique.name} (${critique.target})`,
		`rounds: ${critique.rounds.map((r) => `${r.round}: ${r.total}/${MAX_TOTAL}`).join("  ")}`,
		`round ${last.round} of ${MAX_ROUNDS}, reviewer ${last.reviewer} (${last.context} context)`,
	];
	for (const { id } of DIMENSIONS) {
		const { score, given, reason } = last.scores[id];
		const shown = score === null ? "not assessed" : `${score}/${MAX_SCORE}`;
		const capped =
			score !== given ? ` (reviewer gave ${given}, capped by a finding)` : "";
		lines.push(`  ${id}: ${shown}${capped}. ${reason}`);
	}
	if (last.findings.length > 0) {
		lines.push(
			status === "in-progress"
				? "findings to work on, most severe first:"
				: "what remains, most severe first:",
		);
		for (const f of last.findings) {
			lines.push(
				`  ${f.severity} ${f.ruleId} [${f.dimension}, ${f.source}] ${f.where}: ${f.problem}`,
				`     fix: ${f.fix}`,
			);
		}
	} else lines.push("no findings in the last round");
	const dropped = notRaisedAgain(critique);
	if (dropped.length > 0) {
		lines.push("raised earlier, not raised in the last round (check the fix):");
		for (const f of dropped)
			lines.push(`  ${f.severity} ${f.ruleId} ${f.where}: ${f.problem}`);
	}
	if (last.keep.length > 0)
		lines.push("keep:", ...last.keep.map((k) => `  ${k}`));
	if (last.notes.length > 0)
		lines.push("notes:", ...last.notes.map((n) => `  ${n}`));
	if (last.blockers.length > 0)
		lines.push("not a pass because:", ...last.blockers.map((b) => `  ${b}`));
	lines.push(
		{
			passed: `PASS in round ${last.round}. A person still makes the final design decision.`,
			"in-progress": `REVISE: fix the findings, most severe first, then build the packet for round ${last.round + 1} of ${MAX_ROUNDS}.`,
			stopped: `STOPPED after ${MAX_ROUNDS} rounds without a pass. Report everything above to the user; do not start another round.`,
		}[status],
	);
	return lines.join("\n");
}
