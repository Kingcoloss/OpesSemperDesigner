import {
	type Critique,
	critiqueStatus,
	type Evidence,
	judgeRound,
	plainLine,
	type Review,
	reviewProblems,
	toolFinding,
} from "../../domain/critique/critique.ts";
import { MAX_ROUNDS } from "../../domain/critique/rubric.ts";
import { tell } from "../../domain/critique/tells.ts";
import type { Finding } from "../../domain/finding.ts";
import { highRiskFlow } from "../../domain/scanner/rules.ts";
import { compareSeverity } from "../../domain/severity.ts";
import type { ModelResult } from "../ports/model-provider.ts";
import type { JsonSchema, SchemaValidator } from "../ports/schema-validator.ts";
import type { ContractCheck } from "./check-design-contract.ts";
import { parseModelOutput } from "./parse-model-output.ts";
import type { ScanReport } from "./scan-sources.ts";
import type { VisualReport } from "./verify-visual.ts";

/** Caps for one packet (instructions A4.22). Findings are sorted first, so the most severe are always kept. */
const MAX_TOOL_FINDINGS = 100;
const MAX_NOTES = 40;

/** Turns the tool reports into what the reviewer and the scoring rules see. */
export function gatherEvidence(
	scan: ScanReport,
	visual: VisualReport,
	contract: ContractCheck | undefined,
): Evidence {
	const gaps: string[] = [];
	const notes: string[] = [];
	const findings: Finding[] = [...scan.findings];
	if (scan.scanned === 0)
		gaps.push("The scanner found no supported source file.");
	for (const s of scan.suppressed) {
		notes.push(
			`Recorded choice in the source: ${s.finding.ruleId} at ${s.finding.location?.file ?? "?"}:${s.finding.location?.line ?? "?"}, reason: ${s.reason}`,
		);
	}
	for (const s of scan.skipped)
		notes.push(`Not scanned: ${s.path} (${s.reason})`);
	if (visual.verification === "complete") {
		findings.push(...visual.findings);
		for (const c of visual.captures.filter((capture) => capture.clipped))
			notes.push(`The ${c.viewport.width} px screenshot is cut at the bottom.`);
		for (const b of visual.blocked)
			notes.push(`Not loaded in the render: ${b}`);
	} else {
		gaps.push(`Visual verification incomplete: ${visual.reason}`);
	}
	if (!contract) {
		findings.push({
			ruleId: "PRC-02",
			tier: "reflex",
			severity: tell("PRC-02")?.severity ?? "P1",
			message:
				"No DESIGN.md was found, so no direction or default is recorded.",
			fix: "Write DESIGN.md (command: shape) and pass it with --design.",
		});
	} else {
		findings.push(...contract.findings);
		if (contract.errors.length > 0) {
			gaps.push(
				`${contract.file} has ${contract.errors.length} contract errors; run opessemper-design check.`,
			);
		}
	}
	findings.sort((a, b) => compareSeverity(a.severity, b.severity));
	if (findings.length > MAX_TOOL_FINDINGS) {
		notes.unshift(
			`Only the ${MAX_TOOL_FINDINGS} most severe of ${findings.length} tool findings are listed.`,
		);
	}
	return {
		findings: findings.slice(0, MAX_TOOL_FINDINGS).map(toolFinding),
		gaps: gaps.map((g) => plainLine(g, 600)),
		notes: notes.slice(0, MAX_NOTES).map((n) => plainLine(n, 600)),
	};
}

export type CritiqueStep =
	| { readonly ok: true; readonly critique: Critique }
	| { readonly ok: false; readonly problems: readonly string[] };

/** Why no packet may open for this target now, or undefined. Checked before the slow render. */
export function cannotOpen(
	critique: Critique | undefined,
	target: string,
): string | undefined {
	if (!critique) return undefined;
	if (critique.target !== target) {
		return `The name "${critique.name}" already belongs to ${critique.target}. Pass another --name.`;
	}
	switch (critiqueStatus(critique)) {
		case "passed":
			return `"${critique.name}" already passed. If the user asks for another critique, pass a new --name.`;
		case "stopped":
			return `"${critique.name}" used all ${MAX_ROUNDS} rounds. Report what remains; only the user can ask for another critique (new --name).`;
		case "in-progress":
			return undefined;
	}
}

/** Opens the next round. Building the packet again before a review replaces it and uses no round. */
export function openRound(
	previous: Critique | undefined,
	next: {
		readonly name: string;
		readonly target: string;
		readonly packetId: string;
		readonly evidence: Evidence;
	},
): CritiqueStep {
	const refused = cannotOpen(previous, next.target);
	if (refused) return { ok: false, problems: [refused] };
	const rounds = previous?.rounds ?? [];
	return {
		ok: true,
		critique: {
			name: next.name,
			target: next.target,
			rounds,
			open: {
				round: rounds.length + 1,
				packetId: next.packetId,
				evidence: next.evidence,
			},
		},
	};
}

/** Validates a reviewer's reply (OWASP LLM05) and closes the open round with it. A refused reply changes nothing. */
export function recordReview(
	critique: Critique,
	reply: ModelResult,
	schema: JsonSchema,
	validator: SchemaValidator,
): CritiqueStep {
	const { open, ...rest } = critique;
	if (!open)
		return {
			ok: false,
			problems: [
				`"${critique.name}" has no open packet. Run opessemper-critique packet first.`,
			],
		};
	const parsed = parseModelOutput<Review>(reply, schema, validator);
	if (!parsed.ok) {
		return {
			ok: false,
			problems: [
				parsed.error.message,
				...(parsed.issues ?? []).map((i) => `${i.path || "/"} ${i.message}`),
			],
		};
	}
	const problems = reviewProblems(parsed.value, open.packetId);
	if (problems.length > 0) return { ok: false, problems };
	const flow = highRiskFlow(critique.target) !== undefined;
	return {
		ok: true,
		critique: {
			...rest,
			rounds: [...critique.rounds, judgeRound(open, parsed.value, flow)],
		},
	};
}
