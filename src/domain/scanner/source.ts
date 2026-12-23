/** Maps string offsets to 1-based line and column (UTF-16 code units, as SARIF `utf16CodeUnits`). */
export class LineIndex {
	private readonly starts: number[] = [0];

	constructor(text: string) {
		for (let i = 0; i < text.length; i++) {
			if (text.charCodeAt(i) === 10) this.starts.push(i + 1);
		}
	}

	position(offset: number): { line: number; column: number } {
		let low = 0;
		let high = this.starts.length - 1;
		while (low < high) {
			const mid = (low + high + 1) >> 1;
			if ((this.starts[mid] ?? 0) <= offset) low = mid;
			else high = mid - 1;
		}
		return { line: low + 1, column: offset - (this.starts[low] ?? 0) + 1 };
	}
}

/** File kinds the scanner reads. Anything else is not scanned. */
export type SourceKind =
	"css" | "scss" | "html" | "vue" | "svelte" | "astro" | "jsx" | "js";

const KINDS: Record<string, SourceKind> = {
	css: "css",
	scss: "scss",
	html: "html",
	htm: "html",
	vue: "vue",
	svelte: "svelte",
	astro: "astro",
	jsx: "jsx",
	tsx: "jsx",
	// Plain JavaScript often holds JSX. TypeScript cannot: there `<` is a generic or an assertion.
	js: "jsx",
	mjs: "jsx",
	cjs: "jsx",
	ts: "js",
	mts: "js",
	cts: "js",
};

/** Stylesheets and templates the scanner cannot read. They hold UI, so a scan that meets one is not complete. */
const UNREAD_UI =
	/\.(sass|less|styl|stylus|mdx|ejs|hbs|handlebars|mustache|njk|twig|liquid|pug|haml|slim|erb|php|cshtml|razor|jsp|marko)$/i;

export const SCANNED_EXTENSIONS: readonly string[] = Object.keys(KINDS);

export function sourceKind(path: string): SourceKind | undefined {
	const match = /\.([A-Za-z]+)$/.exec(path);
	return match?.[1] ? KINDS[match[1].toLowerCase()] : undefined;
}

export function isUnreadUi(path: string): boolean {
	return UNREAD_UI.test(path);
}

/** Splits `text` on `separator` at depth 0, outside strings, brackets and parentheses. */
export function splitTopLevel(text: string, separator: string): string[] {
	const parts: string[] = [];
	let depth = 0;
	let quote = "";
	let start = 0;
	for (let i = 0; i < text.length; i++) {
		const ch = text[i];
		if (quote) {
			if (ch === "\\") i++;
			else if (ch === quote) quote = "";
		} else if (ch === '"' || ch === "'") quote = ch;
		else if (ch === "(" || ch === "[") depth++;
		else if (ch === ")" || ch === "]") depth = Math.max(0, depth - 1);
		else if (depth === 0 && ch === separator) {
			parts.push(text.slice(start, i));
			start = i + 1;
		}
	}
	parts.push(text.slice(start));
	return parts;
}
