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

// The rest of the line is read with string methods, not a pattern: lines are untrusted and up to 1 MiB,
// and patterns such as `\s*\}?\s*$` backtrack polynomially on long runs of spaces (CodeQL js/polynomial-redos).
const DIRECTIVE = /opessemper-ignore(-file)?(?![\w-])/;
const RULE_ID = /^[A-Z]{2,4}-\d{2}$/;
// HTML ends a comment at `-->` and also at `--!>`.
const COMMENT_ENDS = ["*/", "-->", "--!>"] as const;

/** Drops a trailing comment end, and the `}` of a JSX comment `{/* ... *\/}`. */
function withoutCommentEnd(text: string): string {
	const trimmed = text.trimEnd();
	const inner = trimmed.endsWith("}")
		? trimmed.slice(0, -1).trimEnd()
		: trimmed;
	const end = COMMENT_ENDS.find((e) => inner.endsWith(e));
	return end ? inner.slice(0, -end.length) : trimmed;
}

/** `RULE-ID[, RULE-ID]: reason`, or undefined when the form is wrong. */
function readBody(
	text: string,
): { rules: string[]; reason: string } | undefined {
	const colon = text.indexOf(":");
	if (colon < 0) return undefined;
	const rules = text
		.slice(0, colon)
		.split(",")
		.map((r) => r.trim());
	if (!rules.every((r) => RULE_ID.test(r))) return undefined;
	return { rules, reason: text.slice(colon + 1).trim() };
}

export function readDirectives(
	text: string,
	knownRules: ReadonlySet<string>,
): { directives: IgnoreDirective[]; problems: DirectiveProblem[] } {
	const directives: IgnoreDirective[] = [];
	const problems: DirectiveProblem[] = [];
	// Lines are counted on "\n" like LineIndex; a CRLF file leaves "\r" at each line end, which trimming removes.
	const lines = text.split("\n");
	for (let index = 0; index < lines.length; index++) {
		const source = lines[index] ?? "";
		const match = DIRECTIVE.exec(source);
		if (!match) continue;
		const line = index + 1;
		const column = match.index + 1;
		const body = readBody(
			withoutCommentEnd(source.slice(match.index + match[0].length)),
		);
		if (!body) {
			problems.push({
				line,
				column,
				message:
					"Ignore comment is not in the form `opessemper-ignore RULE-ID: reason`, so it suppresses nothing.",
			});
			continue;
		}
		const { rules, reason } = body;
		const unknown = rules.filter((r) => !knownRules.has(r));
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
