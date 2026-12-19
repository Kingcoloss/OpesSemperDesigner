/**
 * In-source ignore comments: a recorded, product-specific choice is not a finding (instructions B1.1).
 *
 *   opessemper-ignore FLR-05: 20px icon inside a 44px hit area (DESIGN.md decision 4)
 *   opessemper-ignore-file FLR-04: motion is gated by MotionConfig reducedMotion="user" in app.tsx
 *
 * A line directive covers its own line and the next one. The reason is required; a directive
 * without a known rule id or a reason suppresses nothing and is reported as IGN-01.
 */
export interface IgnoreDirective {
	readonly rules: readonly string[];
	readonly reason: string;
	readonly line: number;
	readonly wholeFile: boolean;
}

export interface DirectiveProblem {
	readonly line: number;
	readonly column: number;
	readonly message: string;
}

const DIRECTIVE = /opessemper-ignore(-file)?(?![\w-])(.*)$/;
const BODY = /^([A-Z]{2,4}-\d{2}(?:\s*,\s*[A-Z]{2,4}-\d{2})*)\s*:\s*(.*)$/;

export function readDirectives(
	text: string,
	knownRules: ReadonlySet<string>,
): { directives: IgnoreDirective[]; problems: DirectiveProblem[] } {
	const directives: IgnoreDirective[] = [];
	const problems: DirectiveProblem[] = [];
	const lines = text.split("\n");
	for (let index = 0; index < lines.length; index++) {
		const source = lines[index] ?? "";
		const match = DIRECTIVE.exec(source);
		if (!match) continue;
		const line = index + 1;
		const column = match.index + 1;
		const rest = (match[2] ?? "").replace(/(\*\/|-->)\s*\}?\s*$/, "").trim();
		const body = BODY.exec(rest);
		if (!body?.[1]) {
			problems.push({
				line,
				column,
				message:
					"Ignore comment is not in the form `opessemper-ignore RULE-ID: reason`, so it suppresses nothing.",
			});
			continue;
		}
		const rules = body[1].split(",").map((r) => r.trim());
		const unknown = rules.filter((r) => !knownRules.has(r));
		const reason = (body[2] ?? "").trim();
		if (unknown.length > 0) {
			problems.push({
				line,
				column,
				message: `Ignore comment names unknown rule ${unknown.join(", ")}, so it suppresses nothing.`,
			});
		} else if (!reason) {
			problems.push({
				line,
				column,
				message: `Ignore comment for ${rules.join(", ")} has no reason, so it suppresses nothing.`,
			});
		} else {
			directives.push({ rules, reason, line, wholeFile: Boolean(match[1]) });
		}
	}
	return { directives, problems };
}

/** The directive that suppresses a finding of `ruleId` at `line`, if any. */
export function suppressing(
	directives: readonly IgnoreDirective[],
	ruleId: string,
	line: number,
): IgnoreDirective | undefined {
	return directives.find(
		(d) =>
			d.rules.includes(ruleId) &&
			(d.wholeFile || d.line === line || d.line === line - 1),
	);
}
