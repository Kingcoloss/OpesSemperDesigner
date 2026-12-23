import { HOLE } from "./literal.ts";
import { splitTopLevel } from "./source.ts";

/**
 * A small, tolerant CSS reader for the scanner (no dependencies, ADR-0004). It understands comments,
 * strings, `url()`, at-rules, CSS nesting and the SCSS subset that matters for rules (`//` comments,
 * `&` nesting, `#{}` interpolation). It does not validate CSS. Offsets are absolute in the file.
 */
export interface CssDeclaration {
	readonly property: string;
	readonly value: string;
	readonly important: boolean;
	readonly offset: number;
}

export interface CssApply {
	readonly tokens: readonly string[];
	readonly offset: number;
}

export interface CssRule {
	/** Selector list with nesting resolved. Empty for declarations directly inside an at-rule. */
	readonly selectors: readonly string[];
	readonly offset: number;
	readonly declarations: CssDeclaration[];
	/** Tailwind `@apply` statements inside this rule. */
	readonly applies: CssApply[];
	/** Preludes of the enclosing at-rules, outermost first, e.g. `@media (prefers-reduced-motion: reduce)`. */
	readonly conditions: readonly string[];
}

export interface CssSheet {
	readonly rules: readonly CssRule[];
	/** Declarations outside any block (an inline `style` attribute). */
	readonly declarations: readonly CssDeclaration[];
	/** True when blocks nested deeper than the limit were skipped unread. */
	readonly truncated: boolean;
}

interface Chunk {
	readonly text: string;
	readonly start: number;
	readonly end: ";" | "{" | "}" | "";
}

const MAX_SELECTOR_COMBINATIONS = 64;
const MAX_DEPTH = 256;

export function parseCss(
	text: string,
	options: {
		readonly base?: number;
		/** Maps an offset in `text` to the file, for CSS inside a string literal; replaces `base`. */
		readonly at?: (offset: number) => number;
		readonly scss?: boolean;
	} = {},
): CssSheet {
	const base = options.base ?? 0;
	const at = options.at ?? ((offset) => base + offset);
	return new CssReader(text, at, options.scss ?? false).read();
}

class CssReader {
	private i = 0;
	private depth = 0;
	private truncated = false;
	private readonly rules: CssRule[] = [];
	private readonly topLevel: CssDeclaration[] = [];

	constructor(
		private readonly text: string,
		private readonly at: (offset: number) => number,
		private readonly scss: boolean,
	) {}

	read(): CssSheet {
		this.block([], [], undefined);
		return {
			rules: this.rules,
			declarations: this.topLevel,
			truncated: this.truncated,
		};
	}

	private block(
		parents: readonly string[],
		conditions: readonly string[],
		current: CssRule | undefined,
	): void {
		for (;;) {
			const chunk = this.chunk();
			const prelude = chunk.text.trim();
			if (chunk.end === "{") {
				if (this.depth >= MAX_DEPTH) {
					this.truncated = true;
					this.skipBlock();
					continue;
				}
				this.depth++;
				this.nested(prelude, chunk, parents, conditions);
				this.depth--;
				continue;
			}
			if (prelude) this.statement(prelude, chunk, current);
			if (chunk.end !== ";") return;
		}
	}

	private nested(
		prelude: string,
		chunk: Chunk,
		parents: readonly string[],
		conditions: readonly string[],
	): void {
		if (prelude.startsWith("@")) {
			if (/^@[\w-]*keyframes\b/i.test(prelude)) {
				this.skipBlock();
				return;
			}
			const rule = this.addRule(parents, [...conditions, prelude], chunk);
			this.block(parents, rule.conditions, rule);
			return;
		}
		const own = splitTopLevel(prelude, ",")
			.map((s) => s.trim())
			.filter(Boolean);
		const rule = this.addRule(nest(parents, own), conditions, chunk);
		this.block(rule.selectors, conditions, rule);
	}

	private addRule(
		selectors: readonly string[],
		conditions: readonly string[],
		chunk: Chunk,
	): CssRule {
		const rule: CssRule = {
			selectors,
			offset: this.at(chunk.start),
			declarations: [],
			applies: [],
			conditions,
		};
		this.rules.push(rule);
		return rule;
	}

	private statement(
		text: string,
		chunk: Chunk,
		current: CssRule | undefined,
	): void {
		const offset = this.at(chunk.start);
		if (text.startsWith("@")) {
			const apply = /^@apply\s+([\s\S]*)$/i.exec(text);
			if (apply?.[1] && current) {
				const tokens = apply[1]
					.replace(/!important\s*$/i, "")
					.split(/\s+/)
					.filter(Boolean);
				current.applies.push({ tokens, offset });
			}
			return;
		}
		const colon = text.indexOf(":");
		// A mixin, `${focusRing};`: kept as a declaration, because it can hold any style.
		if (text === HOLE)
			(current?.declarations ?? this.topLevel).push({
				property: HOLE,
				value: "",
				important: false,
				offset,
			});
		if (colon <= 0) return;
		let value = text.slice(colon + 1).trim();
		const important = /!\s*important\s*$/i.test(value);
		if (important) value = value.replace(/!\s*important\s*$/i, "").trim();
		const declaration: CssDeclaration = {
			property: text.slice(0, colon).trim().toLowerCase(),
			value,
			important,
			offset,
		};
		(current ? current.declarations : this.topLevel).push(declaration);
	}

	private skipBlock(): void {
		let depth = 1;
		while (depth > 0) {
			const chunk = this.chunk();
			if (chunk.end === "{") depth++;
			else if (chunk.end === "}") depth--;
			else if (chunk.end === "") return;
		}
	}

	/** Reads up to the next `;`, `{` or `}` at depth 0, dropping comments. */
	private chunk(): Chunk {
		const { text } = this;
		let out = "";
		let start = -1;
		let depth = 0;
		while (this.i < text.length) {
			const ch = text[this.i] as string;
			const next = text[this.i + 1];
			if (ch === "/" && next === "*") {
				const close = text.indexOf("*/", this.i + 2);
				this.i = close < 0 ? text.length : close + 2;
				out += " ";
				continue;
			}
			if (this.scss && ch === "/" && next === "/") {
				const newline = text.indexOf("\n", this.i);
				this.i = newline < 0 ? text.length : newline;
				continue;
			}
			if (start < 0 && !/\s/.test(ch)) start = this.i;
			if (ch === '"' || ch === "'") {
				out += this.quoted(ch);
				continue;
			}
			if (this.scss && ch === "#" && next === "{") {
				const close = text.indexOf("}", this.i);
				const end = close < 0 ? text.length : close + 1;
				out += text.slice(this.i, end);
				this.i = end;
				continue;
			}
			if (
				(ch === "u" || ch === "U") &&
				/^url\(/i.test(text.slice(this.i, this.i + 4)) &&
				!/[\w-]/.test(text[this.i - 1] ?? "")
			) {
				let first = this.i + 4;
				while (/\s/.test(text[first] ?? "")) first++;
				if (text[first] !== '"' && text[first] !== "'") {
					const close = text.indexOf(")", this.i);
					const end = close < 0 ? text.length : close + 1;
					out += text.slice(this.i, end);
					this.i = end;
					continue;
				}
			}
			if (ch === "(" || ch === "[") depth++;
			else if (ch === ")" || ch === "]") depth = Math.max(0, depth - 1);
			else if (depth === 0 && (ch === ";" || ch === "{" || ch === "}")) {
				this.i++;
				return { text: out, start: start < 0 ? this.i - 1 : start, end: ch };
			}
			out += ch;
			this.i++;
		}
		return { text: out, start: start < 0 ? text.length : start, end: "" };
	}

	private quoted(quote: string): string {
		const { text } = this;
		const from = this.i;
		this.i++;
		while (this.i < text.length) {
			const ch = text[this.i];
			if (ch === "\\") this.i += 2;
			else if (ch === quote || ch === "\n") {
				this.i++;
				break;
			} else this.i++;
		}
		return text.slice(from, this.i);
	}
}

function nest(parents: readonly string[], own: readonly string[]): string[] {
	if (parents.length === 0) return [...own];
	const out: string[] = [];
	for (const parent of parents) {
		for (const child of own) {
			if (out.length >= MAX_SELECTOR_COMBINATIONS) return out;
			out.push(
				child.includes("&")
					? child.replaceAll("&", parent)
					: `${parent} ${child}`,
			);
		}
	}
	return out;
}

/** Selector specificity as [ids, classes/attributes/pseudo-classes, types/pseudo-elements]. */
export type Specificity = readonly [number, number, number];

const LEGACY_PSEUDO_ELEMENTS = new Set([
	"before",
	"after",
	"first-line",
	"first-letter",
]);
const LIST_PSEUDOS = new Set([
	"is",
	"not",
	"has",
	"matches",
	"-webkit-any",
	"-moz-any",
]);

/** Beyond this many nested `:is()`/`:not()` levels the inner part counts as zero (hostile input only). */
const MAX_SELECTOR_DEPTH = 32;

export function specificity(selector: string, depth = 0): Specificity {
	if (depth > MAX_SELECTOR_DEPTH) return [0, 0, 0];
	let a = 0;
	let b = 0;
	let c = 0;
	const add = (s: Specificity) => {
		a += s[0];
		b += s[1];
		c += s[2];
	};
	let i = 0;
	while (i < selector.length) {
		const ch = selector[i] as string;
		if (ch === "#") {
			a++;
			i = identEnd(selector, i + 1);
		} else if (ch === ".") {
			b++;
			i = identEnd(selector, i + 1);
		} else if (ch === "[") {
			b++;
			i = closing(selector, i, "[", "]") + 1;
		} else if (ch === ":") {
			const element = selector[i + 1] === ":";
			const nameStart = i + (element ? 2 : 1);
			const nameEnd = identEnd(selector, nameStart);
			const name = selector.slice(nameStart, nameEnd).toLowerCase();
			let end = nameEnd;
			if (selector[nameEnd] === "(") {
				end = closing(selector, nameEnd, "(", ")");
				const argument = selector.slice(nameEnd + 1, end);
				end++;
				if (!element && LIST_PSEUDOS.has(name)) {
					add(maxSpecificity(splitTopLevel(argument, ","), depth + 1));
					i = end;
					continue;
				}
				if (!element && name.startsWith("nth-")) {
					b++;
					const of = /\bof\s+([\s\S]+)$/.exec(argument);
					if (of?.[1])
						add(maxSpecificity(splitTopLevel(of[1], ","), depth + 1));
					i = end;
					continue;
				}
			}
			if (element || LEGACY_PSEUDO_ELEMENTS.has(name)) c++;
			else if (name !== "where") b++;
			i = end;
		} else if (/[A-Za-z_\\-]/.test(ch) || ch.charCodeAt(0) > 127) {
			c++;
			i = identEnd(selector, i);
		} else i++;
	}
	return [a, b, c];
}

export function compareSpecificity(x: Specificity, y: Specificity): number {
	return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}

function maxSpecificity(
	selectors: readonly string[],
	depth: number,
): Specificity {
	let best: Specificity = [0, 0, 0];
	for (const s of selectors) {
		const current = specificity(s.trim(), depth);
		if (compareSpecificity(current, best) > 0) best = current;
	}
	return best;
}

function identEnd(text: string, from: number): number {
	let i = from;
	while (i < text.length) {
		const ch = text[i] as string;
		if (ch === "\\") i += 2;
		else if (/[\w-]/.test(ch) || ch.charCodeAt(0) > 127) i++;
		else break;
	}
	return i;
}

function closing(
	text: string,
	from: number,
	open: string,
	close: string,
): number {
	let depth = 0;
	let quote = "";
	for (let i = from; i < text.length; i++) {
		const ch = text[i];
		if (quote) {
			if (ch === "\\") i++;
			else if (ch === quote) quote = "";
		} else if (ch === '"' || ch === "'") quote = ch;
		else if (ch === open) depth++;
		else if (ch === close && --depth === 0) return i;
	}
	return text.length - 1;
}

/** Splits a complex selector into compound selectors and combinators, outside brackets and parentheses. */
export function compounds(selector: string): string[] {
	const out: string[] = [];
	let depth = 0;
	let quote = "";
	let current = "";
	const flush = () => {
		if (current.trim()) out.push(current.trim());
		current = "";
	};
	for (let i = 0; i < selector.length; i++) {
		const ch = selector[i] as string;
		if (quote) {
			if (ch === "\\") {
				current += ch + (selector[i + 1] ?? "");
				i++;
				continue;
			}
			if (ch === quote) quote = "";
		} else if (ch === '"' || ch === "'") quote = ch;
		else if (ch === "(" || ch === "[") depth++;
		else if (ch === ")" || ch === "]") depth--;
		else if (depth === 0 && /[\s>+~]/.test(ch)) {
			flush();
			if (ch !== " " && !/\s/.test(ch)) out.push(ch);
			continue;
		}
		current += ch;
	}
	flush();
	return out;
}

const FOCUS_PSEUDOS = /^:(focus|focus-visible|focus-within)(?![\w-])/i;

export interface FocusTarget {
	/** The selector has `:focus`, `:focus-visible` or `:focus-within` outside `:not()`/`:is()`. */
	readonly targetsFocus: boolean;
	readonly focusWithin: boolean;
	/** The `:focus:not(:focus-visible)` pattern: hides the ring for pointer users only. */
	readonly pointerOnly: boolean;
	/** The selector with focus pseudo-classes removed, normalised; `*` for a bare focus selector. */
	readonly base: string;
}

export function focusTarget(selector: string): FocusTarget {
	const pointerOnly = /:not\(\s*:focus-visible\s*\)/i.test(selector);
	const withoutPattern = selector.replace(/:not\(\s*:focus-visible\s*\)/gi, "");
	let targetsFocus = false;
	let focusWithin = false;
	const parts = compounds(withoutPattern).map((part) => {
		if (/^[>+~]$/.test(part)) return part;
		let out = "";
		let depth = 0;
		for (let i = 0; i < part.length; i++) {
			const ch = part[i] as string;
			if (ch === "(" || ch === "[") depth++;
			else if (ch === ")" || ch === "]") depth--;
			if (depth === 0 && ch === ":") {
				const match = FOCUS_PSEUDOS.exec(part.slice(i));
				if (match) {
					targetsFocus = true;
					if (match[1]?.toLowerCase() === "focus-within") focusWithin = true;
					i += match[0].length - 1;
					continue;
				}
			}
			out += ch;
		}
		if (out === "" || out === "*") return "*";
		return out.startsWith("*") && out.length > 1 ? out.slice(1) : out;
	});
	return {
		targetsFocus,
		focusWithin,
		pointerOnly,
		base: parts.join(" ").replace(/\s*([>+~])\s*/g, "$1"),
	};
}
