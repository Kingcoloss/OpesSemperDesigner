import { type CssDeclaration, type CssSheet, parseCss } from "./css.ts";
import { HOLE, type LiteralText } from "./literal.ts";
import {
	type MarkupAttribute,
	type MarkupDialect,
	type MarkupElement,
	parseMarkup,
	TOO_DEEP,
} from "./markup.ts";
import { LineIndex, type SourceKind, sourceKind } from "./source.ts";
import { type ClassToken, classTokens } from "./tailwind.ts";

export interface ParsedElement {
	readonly element: MarkupElement;
	/** Lower-cased in HTML; as written in JSX, where a capital letter means a component. */
	readonly tag: string;
	readonly classes: readonly ClassToken[];
	/** Inline style declarations; offsets point at the `style` attribute. */
	readonly style: readonly CssDeclaration[];
	/** Written inside a script, where `<url>` can be plain text and not a tag. */
	readonly inString: boolean;
}

export interface ParsedSource {
	readonly path: string;
	readonly kind: SourceKind;
	readonly text: string;
	readonly lines: LineIndex;
	/** The stylesheet itself (CSS/SCSS), `<style>` blocks, and CSS in script strings. */
	readonly sheets: readonly CssSheet[];
	readonly elements: readonly ParsedElement[];
	/** Why part of the file was not read. */
	readonly unread: string | undefined;
}

/** Parses a file the scanner supports; undefined for any other extension. */
export function parseSource(
	path: string,
	text: string,
): ParsedSource | undefined {
	const kind = sourceKind(path);
	if (!kind) return undefined;
	const out: Collected = { sheets: [], elements: [], unread: undefined };
	if (kind === "css" || kind === "scss")
		addSheet(out, parseCss(text, { scss: kind === "scss" }));
	else
		addMarkup(
			out,
			text,
			kind === "jsx" || kind === "js" ? kind : "html",
			(offset) => offset,
		);
	return { path, kind, text, lines: new LineIndex(text), ...out };
}

interface Collected {
	readonly sheets: CssSheet[];
	readonly elements: ParsedElement[];
	unread: string | undefined;
}

type OffsetMap = (offset: number) => number;

function addSheet(out: Collected, sheet: CssSheet): void {
	out.sheets.push(sheet);
	if (sheet.truncated) out.unread ??= TOO_DEEP;
}

/** Reads markup or a script, then the scripts and string literals in it. `at` maps its offsets to the file. */
function addMarkup(
	out: Collected,
	text: string,
	dialect: MarkupDialect,
	at: OffsetMap,
): void {
	const doc = parseMarkup(text, dialect);
	out.unread ??= doc.unread;
	for (const element of doc.elements) {
		const attributes = element.attributes.map((a) => ({
			...a,
			offset: at(a.offset),
		}));
		out.elements.push({
			element: { ...element, attributes, offset: at(element.offset) },
			tag: dialect === "jsx" ? element.name : element.name.toLowerCase(),
			classes: classesOf(attributes),
			style: inlineStyle(attributes),
			inString: dialect === "fragment",
		});
	}
	for (const style of doc.styles)
		addSheet(
			out,
			parseCss(style.text, {
				at: (offset) => at(style.offset + offset),
				scss: style.scss,
			}),
		);
	for (const script of doc.scripts)
		addMarkup(out, script.text, script.dialect, (offset) =>
			at(script.offset + offset),
		);
	for (const literal of doc.literals)
		addLiteral(out, literal, (offset) => at(literal.at(offset)));
}

function addLiteral(out: Collected, literal: LiteralText, at: OffsetMap): void {
	if (/<[A-Za-z]/.test(literal.text)) {
		addMarkup(out, literal.text, "fragment", at);
		return;
	}
	if (!literal.text.includes(":")) return;
	if (!literal.tagged && !literal.text.includes("{")) return;
	// A mixin on its own line often has no semicolon: `${focusRing}`. Same length, so offsets hold.
	const css = literal.text.replaceAll(`${HOLE}\n`, `${HOLE};`);
	const sheet = parseCss(css, { at });
	addSheet(out, sheet);
	// A styled component declares its own styles outside any block.
	if (literal.tagged && sheet.declarations.length > 0)
		out.sheets.push({
			rules: [
				{
					selectors: ["&"],
					offset: at(0),
					declarations: [...sheet.declarations],
					applies: [],
					conditions: [],
				},
			],
			declarations: [],
			truncated: false,
		});
}

const STATIC_CLASS = new Set(["class", "className"]);
const BOUND_CLASS = new Set([
	":class",
	"v-bind:class",
	"class:list",
	"[class]",
	"[ngClass]",
]);
const STRING_LITERAL = /(["'`])((?:\\.|(?!\1)[^\\])*?)\1/g;

function classesOf(attributes: readonly MarkupAttribute[]): ClassToken[] {
	const tokens: ClassToken[] = [];
	for (const attr of attributes) {
		if (attr.value === undefined) continue;
		if (STATIC_CLASS.has(attr.name) && attr.kind === "string") {
			tokens.push(...classTokens(attr.value));
		} else if (STATIC_CLASS.has(attr.name) || BOUND_CLASS.has(attr.name)) {
			for (const match of attr.value.matchAll(STRING_LITERAL)) {
				tokens.push(
					...classTokens((match[2] ?? "").replace(/\$\{[^}]*\}/g, " ")),
				);
			}
		}
	}
	return tokens;
}

const BOUND_STYLE = new Set([":style", "v-bind:style", "[ngStyle]"]);

function inlineStyle(attributes: readonly MarkupAttribute[]): CssDeclaration[] {
	const out: CssDeclaration[] = [];
	for (const attr of attributes) {
		if (attr.value === undefined) continue;
		if (attr.name === "style" && attr.kind === "string") {
			for (const d of parseCss(attr.value).declarations) {
				out.push({ ...d, offset: attr.offset });
			}
		} else if (attr.name === "style" || BOUND_STYLE.has(attr.name)) {
			out.push(...objectStyle(attr.value, attr.offset));
		}
	}
	return out;
}

const OBJECT_ENTRY =
	/([A-Za-z_$][\w$]*|"[^"]*"|'[^']*')\s*:\s*("[^"]*"|'[^']*'|`[^`$]*`|-?\d*\.?\d+)(?![\w.])/g;
const UNITLESS = new Set([
	"opacity",
	"z-index",
	"flex",
	"flex-grow",
	"flex-shrink",
	"font-weight",
	"line-height",
	"order",
	"zoom",
	"scale",
]);

/** Literal entries of a JSX/Vue style object: `{ outline: 'none', width: 16 }`. Dynamic values are skipped. */
function objectStyle(source: string, offset: number): CssDeclaration[] {
	const out: CssDeclaration[] = [];
	for (const match of source.matchAll(OBJECT_ENTRY)) {
		const key = (match[1] ?? "").replace(/^["']|["']$/g, "");
		const raw = match[2] ?? "";
		const kebab = key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
		const property = key.startsWith("--")
			? key
			: kebab.startsWith("ms-")
				? `-${kebab}`
				: kebab;
		let value = /^["'`]/.test(raw) ? raw.slice(1, -1) : raw;
		if (!/^["'`]/.test(raw) && !UNITLESS.has(property) && Number(raw) !== 0) {
			value = `${raw}px`;
		}
		const important = /!\s*important\s*$/i.test(value);
		out.push({
			property,
			value: value.replace(/!\s*important\s*$/i, "").trim(),
			important,
			offset,
		});
	}
	return out;
}
