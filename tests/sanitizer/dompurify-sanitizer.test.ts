import { describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { DomPurifySanitizer } from "../../src/adapters/sanitizer/dompurify-sanitizer.ts";
import { XSS_VECTORS } from "./xss-vectors.ts";

// jsdom (parse5) is a spec-compliant HTML parser; the M3 report records a separate check in Chromium.
const window = new JSDOM("").window;
const sanitizer = new DomPurifySanitizer(
	window as unknown as ConstructorParameters<typeof DomPurifySanitizer>[0],
);

const FORBIDDEN_ELEMENTS = new Set([
	"script",
	"iframe",
	"frame",
	"frameset",
	"object",
	"embed",
	"applet",
	"portal",
	"base",
	"link",
	"meta",
	"template",
	"noscript",
	"foreignobject",
	"animate",
	"animatemotion",
	"animatetransform",
	"set",
	"math",
]);
const FORBIDDEN_ATTRIBUTES = new Set([
	"action",
	"formaction",
	"target",
	"ping",
	"srcset",
	"srcdoc",
]);
const SAFE_NAVIGATION = new Set(["http:", "https:", "mailto:", "tel:"]);

/** Problems a browser would see in `html`, judged on jsdom's parse of it. */
function violations(html: string): string[] {
	const doc = new JSDOM(`<!doctype html><body>${html}`).window.document;
	const out: string[] = [];
	for (const el of doc.querySelectorAll("*")) {
		const name = el.localName.toLowerCase();
		if (FORBIDDEN_ELEMENTS.has(name)) out.push(`element ${name}`);
		for (const attr of el.attributes) {
			const attrName = attr.name.toLowerCase();
			if (attrName.startsWith("on")) out.push(`handler ${attrName}`);
			if (FORBIDDEN_ATTRIBUTES.has(attrName)) out.push(`attribute ${attrName}`);
			if (
				attrName === "href" ||
				attrName === "xlink:href" ||
				attrName === "src"
			) {
				const protocol = new URL(attr.value, "https://base.invalid/").protocol;
				const imageData =
					attrName === "src" && name === "img" && protocol === "data:";
				if (!SAFE_NAVIGATION.has(protocol) && !imageData)
					out.push(`${attrName} ${protocol}`);
			}
		}
	}
	return out;
}

describe("DOMPurify allowlist sanitizer", () => {
	test.each(XSS_VECTORS)("neutralises: %s", (_label, markup) => {
		const once = sanitizer.sanitize(markup).html;
		expect(violations(once)).toEqual([]);
		expect(sanitizer.sanitize(once).html).toBe(once);
	});

	test("keeps an ordinary generated screen intact", () => {
		const page = `<style>.card{padding:16px;border-radius:8px}</style>
<header class="top"><nav aria-label="Main"><a href="/">Home</a> <a href="#billing">Billing</a></nav></header>
<main id="content"><h1>Invoices</h1>
<form method="post"><label for="q">Search</label><input id="q" name="q" type="search" placeholder="Invoice number" required>
<button type="submit" class="primary" data-variant="solid">Search</button></form>
<table><thead><tr><th scope="col">Invoice</th><th scope="col">Amount</th></tr></thead><tbody><tr><td>2041</td><td>120.00</td></tr></tbody></table>
<details open><summary>Filters</summary><p>None</p></details>
<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16" stroke="currentColor" stroke-width="2"></path><circle cx="12" cy="12" r="3"></circle></svg>
<img src="data:image/png;base64,iVBORw0KGgo=" alt="Logo"><a href="mailto:billing@example.com">Email us</a></main>`;
		const result = sanitizer.sanitize(page);
		expect(result.removed).toEqual([]);
		for (const kept of [
			"<style>.card{padding:16px;border-radius:8px}</style>",
			'aria-label="Main"',
			'<label for="q">',
			'type="search"',
			"required",
			'data-variant="solid"',
			'<th scope="col">',
			"<details open",
			'viewBox="0 0 24 24"',
			'stroke-width="2"',
			'src="data:image/png;base64,iVBORw0KGgo="',
			'href="mailto:billing@example.com"',
			'method="post"',
		]) {
			expect(result.html).toContain(kept);
		}
	});

	test("reports what it removed", () => {
		const result = sanitizer.sanitize(
			'<a href="javascript:x()" onclick="y()">a</a><script>z()</script>',
		);
		expect(result.removed).toEqual(
			expect.arrayContaining([
				{ kind: "attribute", name: "href", element: "a" },
				{ kind: "attribute", name: "onclick", element: "a" },
				{ kind: "element", name: "script" },
			]),
		);
	});

	test("names the library and version", () => {
		expect(sanitizer.id).toBe("dompurify@3.5.1");
	});
});
