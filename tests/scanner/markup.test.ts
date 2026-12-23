import { describe, expect, test } from "bun:test";
import { parseMarkup, TOO_DEEP } from "../../src/domain/scanner/markup.ts";

const names = (text: string, dialect: "html" | "jsx") =>
	parseMarkup(text, dialect).elements.map((e) => e.name);

describe("JSX", () => {
	test("finds elements in expressions, attributes and children", () => {
		const text = `
			const a = b < c ? <A /> : <B icon={<svg><path d="M0 0" /></svg>} />;
			function f() { return <ul>{items.map((i) => <li key={i}>{i > 1 ? "x" : <em>y</em>}</li>)}</ul>; }`;
		expect(names(text, "jsx")).toEqual([
			"A",
			"B",
			"svg",
			"path",
			"ul",
			"li",
			"em",
		]);
	});

	test("ignores generics, comparisons, strings, template literals, comments and regexes", () => {
		const text = `
			const x = useState<string>("<div>");
			const f = <T,>(v: T) => v;
			const g = <T extends object>(v: T) => v;
			const re = /<span class="(\\w+)">/g;
			// <p>comment</p>
			const t = \`<b>\${a < b ? "<i>" : <strong>s</strong>}</b>\`;
			if (n<limit) {}`;
		expect(names(text, "jsx")).toEqual(["strong"]);
	});

	test("reads attribute kinds, spreads and offsets", () => {
		const text = `<div {...rest} className="a b" onClick={() => go("}")} hidden data-x='1' />`;
		const [el] = parseMarkup(text, "jsx").elements;
		expect(el?.spread).toBe(true);
		expect(el?.attributes.map((a) => [a.name, a.kind, a.value])).toEqual([
			["className", "string", "a b"],
			["onClick", "expression", '() => go("}")'],
			["hidden", "boolean", undefined],
			["data-x", "string", "1"],
		]);
		expect(el?.attributes[0]?.offset).toBe(text.indexOf("className"));
	});

	test("stops at the depth limit and reports it", () => {
		const deep = `${"<div>".repeat(300)}x${"</div>".repeat(300)}`;
		const doc = parseMarkup(`const a = ${deep};`, "jsx");
		expect(doc.unread).toBe(TOO_DEEP);
	});
});

describe("HTML-like templates", () => {
	test("a comment ends where the browser ends it", () => {
		expect(names("<!-- a --!><div>x</div><!-- b -->", "html")).toEqual(["div"]);
		expect(names("<!--><p>x</p><!---><span>y</span>", "html")).toEqual([
			"p",
			"span",
		]);
	});

	test("reads Vue, Svelte and Angular attribute forms", () => {
		const [vue] = parseMarkup(
			'<li @click.stop="go(a > b)" :class="{ x: y }">',
			"html",
		).elements;
		expect(vue?.attributes.map((a) => a.name)).toEqual([
			"@click.stop",
			":class",
		]);
		const [svelte] = parseMarkup(
			"<div on:click|once={() => a > b} {onkeydown} {...props}>",
			"html",
		).elements;
		expect(svelte?.attributes.map((a) => a.name)).toEqual([
			"on:click|once",
			"onkeydown",
		]);
		expect(svelte?.spread).toBe(true);
		const [angular] = parseMarkup(
			'<div (click)="go()" [attr.role]="r">',
			"html",
		).elements;
		expect(angular?.attributes.map((a) => a.name)).toEqual([
			"(click)",
			"[attr.role]",
		]);
	});

	test("collects style blocks and skips script, comments and Astro front matter", () => {
		const text = `---\nconst a = b<c;\n---\n<!-- <p> --><script>if (a<b) "<div>"</script><style lang="scss">.a{}</style><p>x</p>`;
		const doc = parseMarkup(text, "html");
		expect(doc.elements.map((e) => e.name)).toEqual(["script", "style", "p"]);
		expect(doc.styles).toEqual([
			{ text: ".a{}", offset: text.indexOf(".a{}"), scss: true },
		]);
	});
});
