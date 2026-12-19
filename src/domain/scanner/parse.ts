import { type CssDeclaration, type CssSheet, parseCss } from "./css.ts";
import {
	type MarkupAttribute,
	type MarkupElement,
	parseMarkup,
} from "./markup.ts";
import { LineIndex, type SourceKind, sourceKind } from "./source.ts";
import { type ClassToken, classTokens } from "./tailwind.ts";

export interface ParsedElement {
	readonly element: MarkupElement;
	/** Lower-cased in HTML-like files; as written in JSX, where a capital letter means a component. */
	readonly tag: string;
	readonly classes: readonly ClassToken[];
	/** Inline style declarations; offsets point at the `style` attribute. */
	readonly style: readonly CssDeclaration[];
}

export interface ParsedSource {
	readonly path: string;
	readonly kind: SourceKind;
	readonly text: string;
	readonly lines: LineIndex;
	/** The stylesheet itself (CSS/SCSS) or the `<style>` blocks of a template. */
	readonly sheets: readonly CssSheet[];
	readonly elements: readonly ParsedElement[];
	readonly truncated: boolean;
}

/** Parses a file the scanner supports; undefined for any other extension. */
export function parseSource(
	path: string,
	text: string,
): ParsedSource | undefined {
	const kind = sourceKind(path);
	if (!kind) return undefined;
	const lines = new LineIndex(text);
	if (kind === "css" || kind === "scss") {
		const sheet = parseCss(text, { scss: kind === "scss" });
		return {
			path,
			kind,
			text,
			lines,
			sheets: [sheet],
			elements: [],
			truncated: sheet.truncated,
		};
	}
	const markup = parseMarkup(text, kind === "jsx" ? "jsx" : "html");
	const sheets = markup.styles.map((s) =>
		parseCss(s.text, { base: s.offset, scss: s.scss }),
	);
	return {
		path,
		kind,
		text,
		lines,
		sheets,
		elements: markup.elements.map((element) => ({
			element,
			tag: kind === "jsx" ? element.name : element.name.toLowerCase(),
			classes: classesOf(element.attributes),
			style: inlineStyle(element.attributes),
		})),
		truncated: markup.truncated || sheets.some((s) => s.truncated),
	};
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
