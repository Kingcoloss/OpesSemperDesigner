import { HOLE, LiteralBuilder, type LiteralText } from "./literal.ts";

/**
 * A tolerant tag reader for HTML-like templates (HTML, Vue, Svelte, Astro) and scripts (no dependencies,
 * ADR-0004, ADR-0010). It finds start tags with their attributes, `<style>` and `<script>` blocks, and the string
 * literals of a script; it does not build a tree or validate markup. Offsets are absolute in the text it was given.
 */
export interface MarkupAttribute {
	/** Name as written: `onClick`, `@click.stop`, `on:click`, `:class`, `(click)`. */
	readonly name: string;
	/** String content without quotes, or expression source without braces. */
	readonly value: string | undefined;
	readonly kind: "string" | "expression" | "boolean";
	readonly offset: number;
}

export interface MarkupElement {
	/** Tag name as written (`div`, `Button`, `motion.div`). */
	readonly name: string;
	readonly attributes: readonly MarkupAttribute[];
	/** A spread (`{...props}`) can add any attribute, so attribute-based rules skip the element. */
	readonly spread: boolean;
	readonly offset: number;
}

export interface StyleBlock {
	readonly text: string;
	readonly offset: number;
	readonly scss: boolean;
}

export interface ScriptBlock {
	readonly text: string;
	readonly offset: number;
	readonly dialect: MarkupDialect;
}

export interface MarkupDocument {
	readonly elements: readonly MarkupElement[];
	readonly styles: readonly StyleBlock[];
	readonly scripts: readonly ScriptBlock[];
	/** String and template literals of a script; the caller decides which of them hold markup or CSS. */
	readonly literals: readonly LiteralText[];
	/** Why part of the text was not read. */
	readonly unread: string | undefined;
}

/** `jsx` and `js` are scripts, with and without JSX. `fragment` is HTML inside a script. */
export type MarkupDialect = "html" | "fragment" | "jsx" | "js";

export const TOO_DEEP =
	"nested deeper than 256 levels; the deeper part was not read";
const UNCLOSED_TEMPLATE =
	"a template string has no end, so the code after it was not read reliably";

const MAX_DEPTH = 256;
const RAW_TEXT = new Set(["script", "style", "textarea", "title"]);
const REGEX_KEYWORDS = new Set([
	"return",
	"typeof",
	"instanceof",
	"in",
	"of",
	"new",
	"delete",
	"void",
	"throw",
	"case",
	"do",
	"else",
	"yield",
	"await",
	"default",
]);
const OPERATOR_BEFORE_EXPRESSION = "(,=:[!&|?{};+-*%<>~^";

const TAG_NAME = /[A-Za-z][\w:.-]*/y;
const ATTRIBUTE_NAME = /[^\s"'>/=]+/y;
const UNQUOTED_VALUE = /[^\s>]*/y;
const IDENTIFIER = /[\w$]+/y;

/** Sticky match at `index` without copying the rest of the text. */
function matchAt(
	pattern: RegExp,
	text: string,
	index: number,
): string | undefined {
	pattern.lastIndex = index;
	return pattern.exec(text)?.[0];
}

class TooDeep extends Error {}

export function parseMarkup(
	text: string,
	dialect: MarkupDialect,
): MarkupDocument {
	const reader = new MarkupReader(text, dialect);
	let unread: string | undefined;
	try {
		if (dialect === "jsx" || dialect === "js") reader.js(0, undefined);
		else reader.html(dialect === "html" ? astroFrontmatterEnd(text) : 0);
		if (reader.unclosedTemplate) unread = UNCLOSED_TEMPLATE;
	} catch (error) {
		if (!(error instanceof TooDeep)) throw error;
		unread = TOO_DEEP;
	}
	// A parent is recorded after its attributes, which can hold elements; report in document order.
	const elements = [...reader.elements].sort((a, b) => a.offset - b.offset);
	return {
		elements,
		styles: reader.styles,
		scripts: reader.scripts,
		literals: reader.literals,
		unread,
	};
}

/** What a `<script>` holds, or undefined for data such as JSON. */
function scriptDialect(tag: MarkupElement): MarkupDialect | undefined {
	const value = (name: string) =>
		tag.attributes.find((a) => a.name.toLowerCase() === name)?.value ?? "";
	const type = value("type").trim().toLowerCase();
	if (type === "text/babel" || /^[jt]sx$/.test(value("lang"))) return "jsx";
	if (type === "" || type === "module" || /(java|ecma|type)script/.test(type))
		return "js";
	return /template|html|handlebars|mustache/.test(type)
		? "fragment"
		: undefined;
}

function astroFrontmatterEnd(text: string): number {
	if (!text.startsWith("---")) return 0;
	const close = text.indexOf("\n---", 3);
	return close < 0 ? 0 : close + 4;
}

class MarkupReader {
	readonly elements: MarkupElement[] = [];
	readonly styles: StyleBlock[] = [];
	readonly scripts: ScriptBlock[] = [];
	readonly literals: LiteralText[] = [];
	unclosedTemplate = false;
	private depth = 0;
	private lower: string | undefined;

	constructor(
		private readonly text: string,
		private readonly dialect: MarkupDialect,
	) {}

	// ---- HTML-like templates ----

	html(from: number): void {
		const { text } = this;
		if (from > 0)
			this.scripts.push({
				text: text.slice(0, from),
				offset: 0,
				dialect: "js",
			});
		let i = from;
		while (i < text.length) {
			const lt = text.indexOf("<", i);
			if (lt < 0) return;
			i = lt;
			if (text.startsWith("<!--", i)) {
				i = commentEnd(text, i + 4);
				continue;
			}
			const next = text[i + 1] ?? "";
			if (next === "/" || next === "!" || next === "?") {
				const end = text.indexOf(">", i);
				i = end < 0 ? text.length : end + 1;
				continue;
			}
			if (!/[A-Za-z]/.test(next)) {
				i++;
				continue;
			}
			const tag = this.tag(i);
			i = tag.end;
			const lower = tag.element.name.toLowerCase();
			if (!tag.selfClosing && RAW_TEXT.has(lower)) {
				this.lower ??= text.toLowerCase();
				const close = this.lower.indexOf(`</${lower}`, i);
				const end = close < 0 ? text.length : close;
				if (lower === "style") {
					const lang = tag.element.attributes.find((a) => a.name === "lang");
					this.styles.push({
						text: text.slice(i, end),
						offset: i,
						scss: lang?.value === "scss",
					});
				} else if (lower === "script" && this.dialect === "html") {
					// A script inside a string is not read: a browser does not run one set through innerHTML.
					const dialect = scriptDialect(tag.element);
					if (dialect)
						this.scripts.push({ text: text.slice(i, end), offset: i, dialect });
				}
				i = end;
			}
		}
	}

	// ---- Shared start-tag reader ----

	private tag(from: number): {
		element: MarkupElement;
		end: number;
		selfClosing: boolean;
	} {
		const { text } = this;
		const name = matchAt(TAG_NAME, text, from + 1) ?? "";
		const attributes: MarkupAttribute[] = [];
		let spread = false;
		let j = from + 1 + name.length;
		let selfClosing = false;
		let closed = false;
		while (j < text.length) {
			const ch = text[j] as string;
			if (/\s/.test(ch)) {
				j++;
				continue;
			}
			if (ch === ">") {
				j++;
				closed = true;
				break;
			}
			if (ch === "/" && text[j + 1] === ">") {
				j += 2;
				selfClosing = true;
				closed = true;
				break;
			}
			if (ch === "{") {
				const close = this.expressionEnd(j);
				const inner = text.slice(j + 1, close - 1).trim();
				if (inner.startsWith("...")) spread = true;
				else
					attributes.push({
						name: inner,
						value: inner,
						kind: "expression",
						offset: j,
					});
				j = close;
				continue;
			}
			const attrName = matchAt(ATTRIBUTE_NAME, text, j);
			if (!attrName) {
				j++;
				continue;
			}
			// `<div ${attributes}>` can add any attribute, like a spread.
			if (attrName.includes(HOLE)) spread = true;
			const offset = j;
			j += attrName.length;
			while (/\s/.test(text[j] ?? "")) j++;
			if (text[j] !== "=") {
				attributes.push({
					name: attrName,
					value: undefined,
					kind: "boolean",
					offset,
				});
				continue;
			}
			j++;
			while (/\s/.test(text[j] ?? "")) j++;
			const quote = text[j];
			if (quote === '"' || quote === "'") {
				const close = text.indexOf(quote, j + 1);
				const end = close < 0 ? text.length : close;
				attributes.push({
					name: attrName,
					value: text.slice(j + 1, end),
					kind: "string",
					offset,
				});
				j = end + 1;
			} else if (quote === "{") {
				const close = this.expressionEnd(j);
				attributes.push({
					name: attrName,
					value: text.slice(j + 1, close - 1),
					kind: "expression",
					offset,
				});
				j = close;
			} else {
				const value = matchAt(UNQUOTED_VALUE, text, j) ?? "";
				attributes.push({ name: attrName, value, kind: "string", offset });
				j += value.length;
			}
		}
		const element: MarkupElement = { name, attributes, spread, offset: from };
		// A tag left open at the end of a string can still receive attributes, so nothing about it is certain.
		if (closed || this.dialect !== "fragment") this.elements.push(element);
		return { element, end: j, selfClosing };
	}

	/** Index just past the `}` that closes the expression opened at `open`. */
	private expressionEnd(open: number): number {
		if (this.dialect === "jsx") return this.js(open + 1, "}");
		const { text } = this;
		let depth = 0;
		let quote = "";
		for (let i = open; i < text.length; i++) {
			const ch = text[i];
			if (quote) {
				if (ch === "\\") i++;
				else if (ch === quote) quote = "";
			} else if (ch === '"' || ch === "'" || ch === "`") quote = ch;
			else if (ch === "{") depth++;
			else if (ch === "}" && --depth === 0) return i + 1;
		}
		return text.length;
	}

	// ---- JSX / TSX ----

	/** Scans JavaScript from `from` until `terminator` at depth 0 (or the end). Returns the index after it. */
	js(from: number, terminator: "}" | undefined): number {
		if (++this.depth > MAX_DEPTH) throw new TooDeep();
		try {
			return this.jsBody(from, terminator);
		} finally {
			this.depth--;
		}
	}

	private jsBody(from: number, terminator: "}" | undefined): number {
		const { text } = this;
		let i = from;
		let depth = 0;
		let prev = "";
		let word = "";
		// The literal being joined with `+` at each bracket depth.
		const joined: (LiteralBuilder | undefined)[] = [];
		const finish = () => {
			const literal = joined[depth];
			if (literal) this.literals.push(literal.build());
			joined[depth] = undefined;
		};
		const expression = () => {
			const literal = joined[depth];
			if (literal) literal.pendingHole = true;
		};
		/** The builder for a literal at `offset`: the open one after a `+`, or a new one. */
		const literalAt = (offset: number, tagged: boolean): LiteralBuilder => {
			let literal = joined[depth];
			if (!literal || prev !== "+" || tagged) {
				finish();
				literal = new LiteralBuilder(tagged);
				joined[depth] = literal;
			} else if (literal.pendingHole) literal.hole(offset);
			literal.pendingHole = false;
			return literal;
		};
		while (i < text.length) {
			const ch = text[i] as string;
			const next = text[i + 1] ?? "";
			if (/\s/.test(ch)) {
				i++;
				continue;
			}
			if (ch === "/" && next === "/") {
				const newline = text.indexOf("\n", i);
				i = newline < 0 ? text.length : newline;
				continue;
			}
			if (ch === "/" && next === "*") {
				const close = text.indexOf("*/", i + 2);
				i = close < 0 ? text.length : close + 2;
				continue;
			}
			if (ch === '"' || ch === "'") {
				const end = stringEnd(text, i);
				literalAt(i, false).raw(text, i + 1, end - 1);
				i = end;
				prev = "a";
				word = "";
				continue;
			}
			if (ch === "`") {
				// After a name, a call or type arguments the template is tagged: styled.div<Props>`...`.
				const tagged =
					(prev === "a" && !REGEX_KEYWORDS.has(word)) || text[i - 1] === ">";
				i = this.template(i, literalAt(i, tagged));
				prev = "a";
				word = "";
				continue;
			}
			if (/[\w$]/.test(ch)) {
				const match = matchAt(IDENTIFIER, text, i) ?? ch;
				expression();
				word = match;
				prev = "a";
				i += match.length;
				continue;
			}
			const expressionStart =
				prev === "" ||
				OPERATOR_BEFORE_EXPRESSION.includes(prev) ||
				REGEX_KEYWORDS.has(word);
			if (ch === "/" && expressionStart) {
				expression();
				i = regexEnd(text, i);
				prev = "a";
				word = "";
				continue;
			}
			if (
				ch === "<" &&
				this.dialect === "jsx" &&
				expressionStart &&
				prev !== "<" &&
				(/[A-Za-z]/.test(next) || next === ">") &&
				!isTypeParameterList(text, i)
			) {
				i = this.jsxElement(i);
				prev = ")";
				word = "";
				continue;
			}
			word = "";
			if (ch === "{" || ch === "(" || ch === "[") {
				expression();
				depth++;
			} else if (ch === "}" || ch === ")" || ch === "]") {
				finish();
				if (depth === 0 && ch === terminator) return i + 1;
				depth = Math.max(0, depth - 1);
			} else if (ch !== "+" && ch !== ".") finish();
			prev = ch === ")" || ch === "]" ? "a" : ch;
			i++;
		}
		for (; depth >= 0; depth--) finish();
		return text.length;
	}

	private template(open: number, literal: LiteralBuilder): number {
		const { text } = this;
		let i = open + 1;
		let from = i;
		while (i < text.length) {
			const ch = text[i];
			if (ch === "\\") i += 2;
			else if (ch === "`") {
				literal.raw(text, from, i);
				return i + 1;
			} else if (ch === "$" && text[i + 1] === "{") {
				literal.raw(text, from, i);
				literal.hole(i);
				i = this.js(i + 2, "}");
				from = i;
			} else i++;
		}
		this.unclosedTemplate = true;
		return text.length;
	}

	private jsxElement(open: number): number {
		if (++this.depth > MAX_DEPTH) throw new TooDeep();
		try {
			const { text } = this;
			let i: number;
			if (text[open + 1] === ">") i = open + 2;
			else {
				const tag = this.tag(open);
				if (tag.selfClosing) return tag.end;
				i = tag.end;
			}
			while (i < text.length) {
				const ch = text[i];
				if (ch === "{") {
					i = this.js(i + 1, "}");
					continue;
				}
				if (ch !== "<") {
					i++;
					continue;
				}
				const next = text[i + 1] ?? "";
				if (next === "/") {
					const end = text.indexOf(">", i);
					return end < 0 ? text.length : end + 1;
				}
				if (/[A-Za-z]/.test(next) || next === ">") i = this.jsxElement(i);
				else i++;
			}
			return text.length;
		} finally {
			this.depth--;
		}
	}
}

function stringEnd(text: string, open: number): number {
	const quote = text[open];
	for (let i = open + 1; i < text.length; i++) {
		const ch = text[i];
		if (ch === "\\") i++;
		else if (ch === quote || ch === "\n") return i + 1;
	}
	return text.length;
}

function regexEnd(text: string, open: number): number {
	let inClass = false;
	for (let i = open + 1; i < text.length; i++) {
		const ch = text[i];
		if (ch === "\\") i++;
		else if (ch === "\n") return i;
		else if (ch === "[") inClass = true;
		else if (ch === "]") inClass = false;
		else if (ch === "/" && !inClass) {
			let end = i + 1;
			while (/[a-z]/i.test(text[end] ?? "")) end++;
			return end;
		}
	}
	return text.length;
}

/** `<T,>` and `<T extends X>` in TSX are type parameters, not elements. */
function isTypeParameterList(text: string, open: number): boolean {
	return /^<[A-Za-z_$][\w$]*\s*(,|extends\s)/.test(text.slice(open, open + 80));
}

/**
 * Where an HTML comment that opened before `from` ends, as browsers parse it: at `-->` or `--!>`,
 * or at once for the abrupt `<!-->` and `<!--->`. An unclosed comment runs to the end of the text.
 */
function commentEnd(text: string, from: number): number {
	if (text.startsWith(">", from)) return from + 1;
	if (text.startsWith("->", from)) return from + 2;
	// One pass from `from`: searching for each end marker separately would rescan the rest of the file per comment.
	for (
		let i = text.indexOf("--", from);
		i >= 0;
		i = text.indexOf("--", i + 1)
	) {
		if (text[i + 2] === ">") return i + 3;
		if (text[i + 2] === "!" && text[i + 3] === ">") return i + 4;
	}
	return text.length;
}
