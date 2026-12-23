import type { Finding } from "../finding.ts";
import { escalate } from "../severity.ts";
import { SCANNER_RULES, type ScannerRuleId, scannerRule } from "./catalogue.ts";
import {
	type CssDeclaration,
	type CssRule,
	compareSpecificity,
	compounds,
	focusTarget,
	type Specificity,
	specificity,
} from "./css.ts";
import { readDirectives, suppressing } from "./ignore.ts";
import { HOLE } from "./literal.ts";
import type { MarkupAttribute } from "./markup.ts";
import type { ParsedElement, ParsedSource } from "./parse.ts";
import { splitTopLevel } from "./source.ts";
import {
	type ClassToken,
	hasFocusVariant,
	isFocusIndicatorUtility,
	isOutlineRemovalUtility,
	lengthPx,
	parseClassToken,
	sizeUtility,
} from "./tailwind.ts";

/**
 * The scanner rules (ADR-0004). Each rule reports only what the source makes certain; when another
 * scanned file could change the answer (a global focus style, a global reduced-motion reset, a live
 * region in another component) the rule stays silent rather than guess. A finding shows an unchosen
 * default, never who wrote the code.
 */
export interface Suppressed {
	readonly finding: Finding;
	readonly reason: string;
}

export interface Evaluation {
	readonly findings: readonly Finding[];
	readonly suppressed: readonly Suppressed[];
}

interface Raw {
	readonly rule: ScannerRuleId;
	readonly source: ParsedSource;
	readonly offset: number;
	readonly message: string;
}

const MIN_TARGET_PX = 24;
const KNOWN_RULES: ReadonlySet<string> = new Set(
	SCANNER_RULES.map((r) => r.id),
);

export function evaluateSources(sources: readonly ParsedSource[]): Evaluation {
	const context = buildContext(sources);
	const raw: Raw[] = [];
	for (const source of sources) {
		outlineRules(source, context, raw);
		clickableRules(source, raw);
		targetRules(source, raw);
		motionRule(source, context, raw);
		streamingRule(source, context, raw);
		invalidRules(source, raw);
	}

	const findings: Finding[] = [];
	const suppressed: Suppressed[] = [];
	for (const source of sources) {
		const { directives, problems } = readDirectives(source.text, KNOWN_RULES);
		for (const item of raw.filter((r) => r.source === source)) {
			const finding = toFinding(item);
			const line = finding.location?.line ?? 0;
			const directive = suppressing(directives, item.rule, line);
			if (directive) suppressed.push({ finding, reason: directive.reason });
			else findings.push(finding);
		}
		for (const problem of problems) {
			const rule = scannerRule("IGN-01");
			findings.push({
				ruleId: rule.id,
				tier: rule.tier,
				severity: rule.severity,
				message: problem.message,
				fix: rule.fix,
				location: {
					file: source.path,
					line: problem.line,
					column: problem.column,
				},
			});
		}
	}
	const order = (f: Finding) =>
		`${f.location?.file}\u0000${String(f.location?.line).padStart(9, "0")}\u0000${String(f.location?.column).padStart(9, "0")}\u0000${f.ruleId}`;
	const byPosition = (a: Finding, b: Finding) =>
		order(a) < order(b) ? -1 : order(a) > order(b) ? 1 : 0;
	return {
		findings: findings.sort(byPosition),
		suppressed: suppressed.sort((a, b) => byPosition(a.finding, b.finding)),
	};
}

function toFinding(item: Raw): Finding {
	const rule = scannerRule(item.rule);
	const { line, column } = item.source.lines.position(item.offset);
	const risky = highRiskFlow(item.source.path);
	const severity = risky ? escalate(rule.severity) : rule.severity;
	const raised =
		severity !== rule.severity
			? ` Raised from ${rule.severity}: ${risky} is a highest-risk flow.`
			: "";
	return {
		ruleId: rule.id,
		tier: rule.tier,
		severity,
		// biome-ignore lint/suspicious/noTemplateCurlyInString: shown to the user as written in their code
		message: `${item.message}${raised}`.replaceAll(HOLE, "${…}"),
		fix: rule.fix,
		location: { file: item.source.path, line, column },
	};
}

const HIGH_RISK = new Set([
	"checkout",
	"account",
	"accounts",
	"booking",
	"bookings",
	"support",
]);

/** docs/planning/severity.md rule 3: checkout, account, booking and support are raised one level. */
export function highRiskFlow(path: string): string | undefined {
	const words = path
		.replace(/\.[A-Za-z]+$/, "")
		.replace(/([a-z])([A-Z])/g, "$1 $2")
		.toLowerCase()
		.split(/[^a-z]+/);
	return words.find((w) => HIGH_RISK.has(w));
}

// ---------------------------------------------------------------- project context

interface FocusReplacement {
	readonly base: string;
	readonly spec: Specificity;
	readonly viaOutline: boolean;
	readonly file: string;
	readonly offset: number;
	readonly within: boolean;
}

interface Context {
	readonly replacements: readonly FocusReplacement[];
	/** A focus style that applies to every element (`:focus-visible { ... }`). */
	readonly globalFocusStyle: boolean;
	/** `@media (prefers-reduced-motion: reduce) { * { animation...; transition... } }` somewhere. */
	readonly reducedMotionReset: boolean;
	readonly liveRegion: boolean;
}

function rulesOf(source: ParsedSource): CssRule[] {
	return source.sheets.flatMap((sheet) => [...sheet.rules]);
}

function buildContext(sources: readonly ParsedSource[]): Context {
	const replacements: FocusReplacement[] = [];
	let reducedMotionReset = false;
	let liveRegion = false;
	for (const source of sources) {
		for (const rule of rulesOf(source)) {
			const indicators = rule.declarations.filter(isFocusIndicator);
			const applied = rule.applies.some((a) =>
				a.tokens
					.map(parseClassToken)
					.some(
						(t) => hasFocusVariant(t) && isFocusIndicatorUtility(t.utility),
					),
			);
			const viaOutline =
				!applied && indicators.every((d) => d.property.startsWith("outline"));
			for (const selector of rule.selectors) {
				const target = focusTarget(selector);
				const focusStyle =
					(target.targetsFocus &&
						!target.pointerOnly &&
						indicators.length > 0) ||
					applied;
				if (!focusStyle) continue;
				replacements.push({
					base: target.base,
					spec: specificity(selector),
					viaOutline,
					file: source.path,
					offset: rule.offset,
					within: target.focusWithin,
				});
			}
			if (
				rule.conditions.some((c) =>
					/prefers-reduced-motion\s*:\s*reduce/i.test(c),
				) &&
				rule.selectors.some((s) => /(^|[\s>+~])\*/.test(s)) &&
				rule.declarations.some((d) =>
					/^(animation|transition)/.test(d.property),
				)
			) {
				reducedMotionReset = true;
			}
		}
		if (source.elements.some(isLiveRegion) || SCRIPTED_LIVE.test(source.text))
			liveRegion = true;
	}
	return {
		replacements,
		globalFocusStyle: replacements.some((r) => r.base === "*"),
		reducedMotionReset,
		liveRegion,
	};
}

// ---------------------------------------------------------------- FLR-02 focus outline

function isZeroLength(value: string): boolean {
	return /^0(\.0+)?([a-z%]+)?$/.test(value);
}

function isOutlineRemoval(d: CssDeclaration): boolean {
	const value = d.value.toLowerCase().trim();
	switch (d.property) {
		case "outline": {
			const tokens = value.split(/\s+/);
			return (
				tokens.includes("none") ||
				tokens.includes("transparent") ||
				tokens.some(isZeroLength)
			);
		}
		case "outline-style":
			return value === "none" || value === "hidden";
		case "outline-width":
			return isZeroLength(value);
		case "outline-color":
			return value === "transparent";
		default:
			return false;
	}
}

const INDICATOR_PROPERTY =
	/^(outline(-style|-width|-color)?|box-shadow|border(-(top|right|bottom|left|block|inline)(-(start|end))?)?(-(width|style|color))?|background(-color|-image)?|text-decoration(-line|-color|-thickness|-style)?|color)$/;

function isFocusIndicator(d: CssDeclaration): boolean {
	if (!INDICATOR_PROPERTY.test(d.property)) return false;
	if (d.property.startsWith("outline")) return !isOutlineRemoval(d);
	const value = d.value.toLowerCase().trim();
	if (/^(none|unset|initial|revert|inherit)$/.test(value)) return false;
	return !(d.property.startsWith("border") && /^(0|none)(\s|$)/.test(value));
}

function outlineRules(
	source: ParsedSource,
	context: Context,
	raw: Raw[],
): void {
	for (const rule of rulesOf(source)) {
		const removal = rule.declarations.find(isOutlineRemoval);
		const applies = rule.applies.flatMap((a) =>
			a.tokens.map((t) => ({ token: parseClassToken(t), offset: a.offset })),
		);
		const applied = applies.find((a) =>
			isOutlineRemovalUtility(a.token.utility),
		);
		if (!removal && !applied) continue;
		// `${focusRing}` in the same block can hold the replacement.
		if (rule.declarations.some((d) => d.property === HOLE)) continue;
		const sameBlock =
			rule.declarations.some(
				(d) => !d.property.startsWith("outline") && isFocusIndicator(d),
			) ||
			applies.some(
				(a) =>
					hasFocusVariant(a.token) && isFocusIndicatorUtility(a.token.utility),
			);
		const offset = removal?.offset ?? applied?.offset ?? rule.offset;
		const uncovered = rule.selectors.filter((selector) => {
			const target = focusTarget(selector);
			if (target.pointerOnly) return false;
			if (sameBlock && (target.targetsFocus || applied)) return false;
			return !covered(
				context,
				target.base,
				specificity(selector),
				source.path,
				offset,
			);
		});
		if (uncovered.length === 0) continue;
		const what = removal
			? `${removal.property}: ${removal.value}`
			: `@apply ${applied?.token.raw}`;
		raw.push({
			rule: "FLR-02",
			source,
			offset,
			message: `${what} on ${quoteList(uncovered)} with no focus style that replaces it, so keyboard users cannot see where they are.`,
		});
	}

	for (const el of source.elements) {
		const removal = el.classes.find((t) => isOutlineRemovalUtility(t.utility));
		const inline = el.style.find(isOutlineRemoval);
		if (!removal && !inline) continue;
		const replaced = el.classes.some(
			(t) => hasFocusVariant(t) && isFocusIndicatorUtility(t.utility),
		);
		if (replaced || context.globalFocusStyle) continue;
		const what = removal
			? removal.raw
			: `style ${inline?.property}: ${inline?.value}`;
		raw.push({
			rule: "FLR-02",
			source,
			offset: el.element.offset,
			message: `<${el.element.name}> uses ${what} with no focus-visible replacement (ring, outline, border or shadow under a focus variant).`,
		});
	}
}

function covered(
	context: Context,
	base: string,
	spec: Specificity,
	file: string,
	offset: number,
): boolean {
	return context.replacements.some((r) => {
		const matches =
			r.base === base ||
			r.base === "*" ||
			(r.within &&
				(base.startsWith(`${r.base} `) || base.startsWith(`${r.base}>`)));
		if (!matches) return false;
		if (!r.viaOutline) return true;
		const order = compareSpecificity(r.spec, spec);
		// Across files the cascade order is unknown, so an equal-specificity outline counts.
		return order > 0 || (order === 0 && (r.file !== file || r.offset > offset));
	});
}

// ---------------------------------------------------------------- FLR-03 clickable static elements

const STATIC_CLICKABLE = new Set([
	"div",
	"span",
	"li",
	"img",
	"p",
	"section",
	"article",
	"td",
	"tr",
]);
const INTERACTIVE_ROLES = new Set([
	"button",
	"link",
	"checkbox",
	"menuitem",
	"menuitemcheckbox",
	"menuitemradio",
	"option",
	"radio",
	"switch",
	"tab",
	"treeitem",
	"gridcell",
	"combobox",
	"slider",
	"spinbutton",
	"textbox",
	"searchbox",
	"scrollbar",
]);

/** `onClick`, `onclick`, `@click.stop`, `v-on:click`, `on:click|once`, `(click)` all give `click`. */
function eventOf(name: string): string | undefined {
	let event: string;
	if (name.startsWith("@")) event = name.slice(1);
	else if (name.startsWith("v-on:")) event = name.slice(5);
	else if (name.startsWith("on:")) event = name.slice(3);
	else if (/^\(.+\)$/.test(name)) event = name.slice(1, -1);
	else if (/^on[A-Za-z]/.test(name)) event = name.slice(2);
	else return undefined;
	return event.split(/[.|]/)[0]?.toLowerCase();
}

interface Bound {
	readonly value: string | undefined;
	/** Only known at run time: an expression or a bound attribute. */
	readonly dynamic: boolean;
}

function attribute(
	attrs: readonly MarkupAttribute[],
	name: string,
): Bound | undefined {
	for (const a of attrs) {
		const plain = a.name
			.replace(/^(:|v-bind:)/, "")
			.replace(/^\[(attr\.)?(.+)\]$/, "$2")
			.toLowerCase();
		if (plain !== name) continue;
		const dynamic =
			a.kind === "expression" ||
			plain !== a.name.toLowerCase() ||
			a.value?.includes(HOLE) === true;
		return { value: a.value, dynamic };
	}
	return undefined;
}

function clickableRules(source: ParsedSource, raw: Raw[]): void {
	for (const el of source.elements) {
		if (!STATIC_CLICKABLE.has(el.tag) || el.element.spread) continue;
		const attrs = el.element.attributes;
		if (!attrs.some((a) => eventOf(a.name) === "click")) continue;
		const missing: string[] = [];
		const role = attribute(attrs, "role");
		const roleName = role?.value?.trim().split(/\s+/)[0] ?? "";
		if (!role || (!role.dynamic && !INTERACTIVE_ROLES.has(roleName))) {
			missing.push(role ? `an interactive role (has "${roleName}")` : "a role");
		}
		const tab = attribute(attrs, "tabindex");
		const tabNumber = Number(tab?.value?.trim());
		const literal =
			tab !== undefined && /^-?\d+$/.test(tab.value?.trim() ?? "");
		if (!tab || (literal && tabNumber < 0) || (!tab.dynamic && !literal)) {
			missing.push("tabindex=0");
		}
		if (
			!attrs.some((a) => /^key(down|up|press)$/.test(eventOf(a.name) ?? ""))
		) {
			missing.push("a key handler for Enter and Space");
		}
		if (missing.length === 0) continue;
		raw.push({
			rule: "FLR-03",
			source,
			offset: el.element.offset,
			message: `<${el.element.name}> has a click handler but is missing ${missing.join(", ")}; keyboard and screen-reader users cannot use it.`,
		});
	}
}

// ---------------------------------------------------------------- FLR-05 target size

const NATIVE_INTERACTIVE = new Set(["button", "select", "textarea", "summary"]);
const INLINE_LEVEL = new Set([
	"a",
	"span",
	"label",
	"b",
	"i",
	"em",
	"strong",
	"small",
	"abbr",
	"code",
	"kbd",
	"mark",
	"q",
	"s",
	"u",
	"sub",
	"sup",
	"time",
	"var",
	"cite",
]);
const BLOCKISH_DISPLAY =
	/^(block|inline-block|flex|inline-flex|grid|inline-grid|table|inline-table|flow-root|list-item)$/;
const HIDDEN_CLASS = /^(sr-only|hidden|invisible|opacity-0)$/;

interface Box {
	readonly sizes: Map<string, { px: number; label: string; offset: number }>;
	display?: string;
	hidden: boolean;
	padX: boolean;
	padY: boolean;
	borderBox: boolean;
}

function emptyBox(): Box {
	return {
		sizes: new Map(),
		hidden: false,
		padX: false,
		padY: false,
		borderBox: false,
	};
}

const SIZE_PROPERTY: Record<string, string> = {
	width: "w",
	"inline-size": "w",
	height: "h",
	"block-size": "h",
	"min-width": "min-w",
	"min-inline-size": "min-w",
	"min-height": "min-h",
	"min-block-size": "min-h",
	"max-width": "max-w",
	"max-inline-size": "max-w",
	"max-height": "max-h",
	"max-block-size": "max-h",
};

function addDeclarations(
	box: Box,
	declarations: readonly CssDeclaration[],
): void {
	for (const d of declarations) {
		const value = d.value.toLowerCase().trim();
		const key = SIZE_PROPERTY[d.property];
		if (key) {
			const px = lengthPx(value);
			if (px !== undefined) {
				box.sizes.set(key, {
					px,
					label: `${d.property}: ${d.value}`,
					offset: d.offset,
				});
			}
		} else if (d.property === "display") {
			box.display = value;
			if (value === "none") box.hidden = true;
		} else if (
			(d.property === "visibility" && value === "hidden") ||
			(d.property === "opacity" && Number(value) === 0)
		) {
			box.hidden = true;
		} else if (d.property === "box-sizing") {
			box.borderBox = value === "border-box";
		} else if (/^padding/.test(d.property) && !/^0(px)?$/.test(value)) {
			if (/(-inline|-left|-right)/.test(d.property)) box.padX = true;
			else if (/(-block|-top|-bottom)/.test(d.property)) box.padY = true;
			else box.padX = box.padY = true;
		}
	}
}

function addClasses(
	box: Box,
	classes: readonly ClassToken[],
	offset: number,
): void {
	for (const token of classes) {
		if (token.variants.length > 0) continue;
		if (HIDDEN_CLASS.test(token.utility)) box.hidden = true;
		if (BLOCKISH_DISPLAY.test(token.utility)) box.display = token.utility;
		const size = sizeUtility(token.utility);
		if (!size) continue;
		const keys = size.property === "size" ? ["w", "h"] : [size.property];
		for (const key of keys)
			box.sizes.set(key, { px: size.px, label: token.raw, offset });
	}
	// Tailwind's preflight sets border-box, so utility sizes are the outer size.
	if (classes.length > 0) box.borderBox = true;
}

/** The first axis that the author set below 24px, if any. */
function undersized(
	box: Box,
): { px: number; label: string; offset: number } | undefined {
	for (const axis of ["w", "h"] as const) {
		const min = box.sizes.get(`min-${axis}`);
		if (min && min.px >= MIN_TARGET_PX) continue;
		const padded = axis === "w" ? box.padX : box.padY;
		const exact = box.sizes.get(axis);
		if (exact && exact.px < MIN_TARGET_PX && (box.borderBox || !padded))
			return exact;
		const max = box.sizes.get(`max-${axis}`);
		if (max && max.px < MIN_TARGET_PX) return max;
	}
	return undefined;
}

function isInteractiveElement(el: ParsedElement): boolean {
	const attrs = el.element.attributes;
	if (!/^[a-z]/.test(el.tag)) return false;
	if (NATIVE_INTERACTIVE.has(el.tag)) return true;
	if (el.tag === "input") {
		const type = attribute(attrs, "type");
		return type?.dynamic === true || type?.value?.toLowerCase() !== "hidden";
	}
	if (el.tag === "a" && attribute(attrs, "href")) return true;
	const role = attribute(attrs, "role");
	if (role && !role.dynamic && INTERACTIVE_ROLES.has(role.value?.trim() ?? ""))
		return true;
	return attrs.some((a) => eventOf(a.name) === "click");
}

const INTERACTIVE_COMPOUND =
	/^(button|select|textarea|summary|input|a)(?![\w-])|\[role=["']?(button|link|checkbox|switch|tab|menuitem|radio|option)["']?\]|\[href\]/i;

function targetRules(source: ParsedSource, raw: Raw[]): void {
	for (const el of source.elements) {
		if (!isInteractiveElement(el)) continue;
		const box = emptyBox();
		addClasses(box, el.classes, el.element.offset);
		addDeclarations(box, el.style);
		if (box.hidden) continue;
		if (INLINE_LEVEL.has(el.tag) && !BLOCKISH_DISPLAY.test(box.display ?? ""))
			continue;
		const small = undersized(box);
		if (!small) continue;
		raw.push({
			rule: "FLR-05",
			source,
			offset: el.element.offset,
			message: `<${el.element.name}> is set to ${small.px}px (${small.label}); WCAG 2.2 target size needs 24 x 24 CSS px unless the spacing exception applies.`,
		});
	}

	for (const rule of rulesOf(source)) {
		const subjects = rule.selectors.map((s) => {
			const parts = compounds(s).filter((p) => !/^[>+~]$/.test(p));
			return { selector: s, subject: parts[parts.length - 1] ?? "" };
		});
		const match = subjects.find(
			({ subject }) =>
				INTERACTIVE_COMPOUND.test(subject) &&
				!/::|:(before|after)\b/i.test(subject) &&
				!/^input\[type=["']?hidden/i.test(subject),
		);
		if (!match) continue;
		const box = emptyBox();
		addDeclarations(box, rule.declarations);
		if (box.hidden) continue;
		if (
			/^a(?![\w-])/i.test(match.subject) &&
			!BLOCKISH_DISPLAY.test(box.display ?? "")
		)
			continue;
		const small = undersized(box);
		if (!small) continue;
		raw.push({
			rule: "FLR-05",
			source,
			offset: small.offset,
			message: `"${match.selector}" sets ${small.label}; WCAG 2.2 target size needs 24 x 24 CSS px unless the spacing exception applies.`,
		});
	}
}

// ---------------------------------------------------------------- FLR-04 reduced motion

const MOTION_PROPERTY =
	/^(all|transform|translate|rotate|scale|top|right|bottom|left|inset(-.+)?|margin(-.+)?|width|height|(min|max)-(width|height)|offset(-.+)?|flex(-basis)?|background-position)$/;
const TIMING_KEYWORD =
	/^(ease|linear|ease-in|ease-out|ease-in-out|step-start|step-end|allow-discrete|normal)$|^(cubic-bezier|steps|linear)\(/;

function isMotion(d: CssDeclaration): boolean {
	const value = d.value.toLowerCase().trim();
	if (value === HOLE) return false;
	switch (d.property) {
		case "animation":
		case "animation-name":
			return value !== "none" && !/^none(\s|,|$)/.test(value) && value !== "";
		case "transition":
			return splitTopLevel(value, ",").some((item) => {
				const tokens = item.trim().split(/\s+/).filter(Boolean);
				if (tokens.length === 0 || tokens[0] === "none") return false;
				const duration = tokens.find((t) => /^-?[\d.]+m?s$/.test(t));
				if (!duration || Number.parseFloat(duration) === 0) return false;
				const property =
					tokens.find(
						(t) => /^-?[a-z][a-z-]*$/.test(t) && !TIMING_KEYWORD.test(t),
					) ?? "all";
				return MOTION_PROPERTY.test(property);
			});
		case "transition-property":
			return value.split(",").some((p) => MOTION_PROPERTY.test(p.trim()));
		case "scroll-behavior":
			return value === "smooth";
		default:
			return false;
	}
}

function isMotionUtility(utility: string): boolean {
	return (
		/^animate-(?!none$|pulse$)/.test(utility) ||
		/^transition(-all|-transform)?$/.test(utility) ||
		utility === "scroll-smooth"
	);
}

function motionRule(source: ParsedSource, context: Context, raw: Raw[]): void {
	if (context.reducedMotionReset || /prefers-reduced-motion/i.test(source.text))
		return;
	const hits: { offset: number; label: string }[] = [];
	for (const rule of rulesOf(source)) {
		if (rule.conditions.some((c) => /prefers-reduced-motion/i.test(c)))
			continue;
		for (const d of rule.declarations) {
			if (isMotion(d))
				hits.push({ offset: d.offset, label: `${d.property}: ${d.value}` });
		}
		for (const apply of rule.applies) {
			const motion = apply.tokens
				.map(parseClassToken)
				.find(
					(t) =>
						isMotionUtility(t.utility) && !t.variants.includes("motion-safe"),
				);
			if (motion)
				hits.push({ offset: apply.offset, label: `@apply ${motion.raw}` });
		}
	}
	for (const el of source.elements) {
		if (el.classes.some((t) => t.variants.includes("motion-reduce"))) continue;
		const motion = el.classes.find(
			(t) => isMotionUtility(t.utility) && !t.variants.includes("motion-safe"),
		);
		if (motion) hits.push({ offset: el.element.offset, label: motion.raw });
		const inline = el.style.find(isMotion);
		if (inline) {
			hits.push({
				offset: el.element.offset,
				label: `style ${inline.property}: ${inline.value}`,
			});
		}
	}
	const first = hits.sort((a, b) => a.offset - b.offset)[0];
	if (!first) return;
	raw.push({
		rule: "FLR-04",
		source,
		offset: first.offset,
		message: `${hits.length} motion declaration${hits.length === 1 ? "" : "s"} (first: ${first.label}) and no prefers-reduced-motion handling in this file or a global reduced-motion reset in the scanned files.`,
	});
}

// ---------------------------------------------------------------- CMP-03 streamed output

// Each pattern carries its label, so the message never reprocesses matched text (which can hold long runs of spaces).
const STREAMING: readonly {
	readonly pattern: RegExp;
	readonly label: string;
}[] = [
	{ pattern: /\buseChat\s*\(/, label: "useChat" },
	{ pattern: /\buseCompletion\s*\(/, label: "useCompletion" },
	{ pattern: /\buseAssistant\s*\(/, label: "useAssistant" },
	{ pattern: /\bnew\s+EventSource\s*\(/, label: "new EventSource" },
	{ pattern: /\.getReader\s*\(\s*\)/, label: ".getReader()" },
	{ pattern: /text\/event-stream/, label: "text/event-stream" },
	{ pattern: /\bstreamText\s*\(/, label: "streamText" },
	{ pattern: /\breadStreamableValue\s*\(/, label: "readStreamableValue" },
	{ pattern: /\bstream\s*:\s*true\b/, label: "stream: true" },
];

/** A live region that a script sets on an element it made. */
const SCRIPTED_LIVE = /\.ariaLive\s*=|\.setAttribute\(\s*["']aria-live["']/;

function isLiveRegion(el: ParsedElement): boolean {
	if (el.tag === "output") return true;
	const attrs = el.element.attributes;
	const live = attribute(attrs, "aria-live");
	if (live && (live.dynamic || live.value?.trim().toLowerCase() === "polite"))
		return true;
	const role = attribute(attrs, "role");
	return (
		role !== undefined &&
		(role.dynamic || /^(log|status)$/.test(role.value?.trim() ?? ""))
	);
}

function streamingRule(
	source: ParsedSource,
	context: Context,
	raw: Raw[],
): void {
	const rendersText = source.elements.some(
		(el) => !el.inString || STATIC_CLICKABLE.has(el.tag),
	);
	if (context.liveRegion || !rendersText) return;
	let first: { index: number; label: string } | undefined;
	for (const { pattern, label } of STREAMING) {
		const match = pattern.exec(source.text);
		if (match && (!first || match.index < first.index))
			first = { index: match.index, label };
	}
	if (!first) return;
	raw.push({
		rule: "CMP-03",
		source,
		offset: first.index,
		message: `Streams model output (${first.label}) but no scanned file has an aria-live="polite", role="log" or role="status" region, so screen readers miss the reply.`,
	});
}

// ---------------------------------------------------------------- CMP-11 :invalid before interaction

const INVALID_VARIANT = /^(invalid|peer-invalid|group-invalid)(\/.+)?$/;

function invalidGated(selector: string): boolean {
	return (
		/:not\(\s*:placeholder-shown\s*\)/i.test(selector) ||
		/[.[][\w-]*(validated|touched|dirty|submitted|interacted)/i.test(selector)
	);
}

function invalidRules(source: ParsedSource, raw: Raw[]): void {
	for (const rule of rulesOf(source)) {
		const selector = rule.selectors.find(
			(s) => /:invalid(?![\w-])/i.test(s) && !invalidGated(s),
		);
		const applied = rule.applies
			.flatMap((a) => a.tokens.map(parseClassToken))
			.find((t) => t.variants.some((v) => INVALID_VARIANT.test(v)));
		if (selector) {
			raw.push({
				rule: "CMP-11",
				source,
				offset: rule.offset,
				message: `"${selector}" styles fields as invalid before the user has typed anything.`,
			});
		} else if (applied) {
			raw.push({
				rule: "CMP-11",
				source,
				offset: rule.offset,
				message: `@apply ${applied.raw} styles fields as invalid before the user has typed anything.`,
			});
		}
	}
	for (const el of source.elements) {
		const token = el.classes.find((t) =>
			t.variants.some((v) => INVALID_VARIANT.test(v)),
		);
		if (!token) continue;
		raw.push({
			rule: "CMP-11",
			source,
			offset: el.element.offset,
			message: `<${el.element.name}> uses ${token.raw}, which shows the error state before the user has typed anything.`,
		});
	}
}

function quoteList(items: readonly string[]): string {
	const shown = items.slice(0, 3).map((s) => `"${s}"`);
	return items.length > 3
		? `${shown.join(", ")} and ${items.length - 3} more`
		: shown.join(", ");
}
