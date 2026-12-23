// biome-ignore-all lint/suspicious/noTemplateCurlyInString: the strings are source code under test
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import scanSchema from "../../schemas/scan-report.v1.schema.json" with {
	type: "json",
};
import { scanSources } from "../../src/application/use-cases/scan-sources.ts";
import { runScanCli } from "../../src/infrastructure/cli/scan-cli.ts";

/** `rule@line:column` for each finding, in report order. */
function found(path: string, text: string): string[] {
	return scanSources([{ path, text }], { threshold: "P3" }).findings.map(
		(f) => `${f.ruleId}@${f.location?.line}:${f.location?.column}`,
	);
}

// The dashboard trial (2026-12-23): three P0 violations in a template string, reported as PASS.
const TEMPLATE = `const rows = [1, 2];
app.innerHTML = \`
<style>.row:focus { outline: none } .row { animation: slide 2s }</style>
\${rows.map((r) => \`<div class="row" onclick="go(\${r})">\${r < 2 ? "a" : "b"}</div>\`)}\`;
`;
const TRIAL = ["FLR-02@3:21", "FLR-04@3:44", "FLR-03@4:20"];

describe("markup and CSS in script strings", () => {
	test.each([
		"app.js",
		"app.mjs",
		"app.cjs",
		"app.ts",
		"app.mts",
		"app.cts",
		"app.jsx",
		"app.tsx",
	])("%s is read, with positions in the file", (path) => {
		expect(found(path, TEMPLATE)).toEqual(TRIAL);
	});

	test.each(["index.html", "App.vue", "App.svelte"])(
		"an inline script in %s is read",
		(path) => {
			expect(found(path, `<script>\n${TEMPLATE}</script>`)).toEqual(
				TRIAL.map((t) => t.replace(/@(\d)/, (_, n) => `@${Number(n) + 1}`)),
			);
		},
	);

	test("Astro front matter, text/babel and template scripts are read; JSON is not", () => {
		const row = '<div onclick="go()">x</div>';
		expect(found("a.astro", `---\nconst a = '${row}';\n---\n<p>x</p>`)).toEqual(
			["FLR-03@2:12"],
		);
		expect(
			found(
				"a.html",
				"<script type='text/babel'><div onClick={go} /></script>",
			),
		).toEqual(["FLR-03@1:27"]);
		expect(
			found("a.html", `<script type="text/x-template">${row}</script>`),
		).toEqual(["FLR-03@1:32"]);
		expect(
			found(
				"a.html",
				`<script type="application/json">{"a": "<div onclick='x'>"}</script>`,
			),
		).toEqual([]);
	});

	test("JSX in a .js file is read; a comparison or a TypeScript generic is not a tag", () => {
		expect(found("a.js", "const A = () => <div onClick={go}>x</div>;")).toEqual(
			["FLR-03@1:17"],
		);
		const generic = "const f = <div,>(x: div) => x; const v = <span>y; a<b";
		expect(found("a.ts", generic)).toEqual([]);
	});

	test("escaped quotes and closing tags in a string are decoded", () => {
		expect(
			found(
				"a.js",
				`const a = "<script>x<\\/script>\\n<div class=\\"a\\" onclick=\\"go()\\">x<\\/div>";`,
			),
		).toEqual(["FLR-03@1:33"]);
	});

	test("strings joined with + are read as one piece of markup", () => {
		expect(
			found(
				"a.js",
				`h += '<div class="' + cls('x') + '"' +\n ' onclick="go()">' + name + '</div>';`,
			),
		).toEqual(["FLR-03@1:7"]);
		expect(
			found(
				"a.js",
				`h += '<div role="' + role + '" tabindex="0" onkeydown="k()" onclick="go()">';`,
			),
		).toEqual([]);
	});

	test("what only run time knows is not reported", () => {
		for (const markup of [
			'<div ${attrs} onclick="go()">x</div>',
			'<div role="${role}" tabindex="${i}" onkeydown="k()" onclick="go()">x</div>',
			'<button style="width:${w}px;height:${h}px">x</button>',
			'<p style="animation:${a}">x</p>',
		]) {
			expect(found("a.js", `const a = \`${markup}\`;`)).toEqual([]);
		}
		// A tag that is never closed in the string can still receive attributes elsewhere.
		expect(found("a.js", `const a = '<div onclick="go()" ';`)).toEqual([]);
	});

	test("CSS in a string, a css template and a styled component is read", () => {
		expect(
			found("a.js", "s.textContent = `a:focus { outline: none; }`;"),
		).toEqual(["FLR-02@1:28"]);
		expect(
			found("a.ts", "const A = styled.input<Props>`\n  outline: none;\n`;"),
		).toEqual(["FLR-02@2:3"]);
		expect(
			found(
				"a.ts",
				"const A = styled.input`\n outline: none;\n &:focus-visible { outline: 2px solid; }`;",
			),
		).toEqual([]);
		// A mixin can hold the focus style, so the removal is not certain.
		expect(
			found("a.ts", "const A = styled.input`\n  outline: none;\n  ${ring}\n`;"),
		).toEqual([]);
	});

	test("ordinary code gives no findings", () => {
		const code = `import x from "y";
const re = /<div onclick="a">/;
// <div onclick="go()">
const msg = "<div> is not allowed; a { b: c }";
const o = { outline: "none", width: 10 };
if (a < b && c > d) f(\`\${a}: \${b}\`);`;
		expect(found("a.js", code)).toEqual([]);
		expect(found("a.ts", code)).toEqual([]);
	});

	test("a live region set by script satisfies CMP-03", () => {
		const page = "new EventSource('/s'); el.innerHTML = '<p>x</p>';";
		expect(found("a.js", page)).toEqual(["CMP-03@1:1"]);
		// Usage text in a command-line script is not a page.
		expect(
			found("a.mjs", "r.getReader(); console.log('run.mjs <url> [<url>]');"),
		).toEqual([]);
		expect(
			found("a.js", `${page} el.setAttribute("aria-live", "polite");`),
		).toEqual([]);
		expect(found("a.js", `${page} el.ariaLive = "polite";`)).toEqual([]);
	});

	test("ignore comments work inside a template string", () => {
		const report = scanSources(
			[
				{
					path: "a.js",
					text: "a = `\n<!-- opessemper-ignore FLR-03: keys are handled on the grid -->\n<div onclick='go()'>x</div>`;",
				},
			],
			{ threshold: "P1" },
		);
		expect(report.findings).toEqual([]);
		expect(report.suppressed).toHaveLength(1);
	});

	test("messages show an interpolation as ${…}", () => {
		const [finding] = scanSources(
			[{ path: "a.ts", text: "css`${Button}:focus { outline: none; }`" }],
			{ threshold: "P1" },
		).findings;
		expect(finding?.message).toContain('"${…}:focus"');
	});
});

describe("a scan that did not read everything", () => {
	let cwd: string;
	beforeEach(() => {
		cwd = mkdtempSync(join(tmpdir(), "opessemper-scan-"));
		writeFileSync(join(cwd, "ok.css"), "a { color: red }");
	});
	afterEach(() => rmSync(cwd, { recursive: true, force: true }));

	function run(...argv: string[]) {
		const out: string[] = [];
		const err: string[] = [];
		const code = runScanCli(argv, {
			stdout: (t) => out.push(t),
			stderr: (t) => err.push(t),
			cwd,
			env: {},
			readStdin: () => "",
		});
		return { code, out: out.join("\n"), err: err.join("\n") };
	}
	const write = (name: string, text: string) =>
		writeFileSync(join(cwd, name), text);

	test("the trial project fails instead of passing", () => {
		write("index.html", '<main id="app"></main><script src="app.js"></script>');
		write("app.js", TEMPLATE);
		const { code, out } = run();
		expect(code).toBe(1);
		expect(out).toContain("P0 3");
	});

	test.each([
		["a UI language it cannot read", "theme.less", "a{}"],
		["a file over the size limit", "app.js", "x".repeat(1024 * 1024 + 1)],
		["nesting past the limit", "deep.css", "a{".repeat(300)],
		["a script it lost track of", "odd.js", "if (a) /`/.test(b);\nf('<p>');"],
	])("%s is INCOMPLETE and exit 2, never PASS", (_label, name, text) => {
		write(name, text);
		const { code, out, err } = run();
		expect(code).toBe(2);
		expect(out).toContain(`skipped ${name}: `);
		expect(out.split("\n").at(-1)).toStartWith("INCOMPLETE (threshold P1)");
		expect(err).toContain("not read");
		const json = JSON.parse(run("--format", "json").out);
		expect(json).toMatchObject({ pass: false, complete: false });
		const validate = new Ajv2020({ strict: true }).compile(scanSchema);
		expect(validate(json)).toBe(true);
	});

	test("a finding still wins: exit 1", () => {
		write("theme.less", "a{}");
		write("bad.css", "a:focus{outline:0}");
		const { code, out } = run();
		expect(code).toBe(1);
		expect(out.split("\n").at(-1)).toStartWith("FAIL");
	});

	test("a minified file in a folder is listed but does not block; a named one does", () => {
		write("lib.min.js", "x");
		const folder = run();
		expect(folder.code).toBe(0);
		expect(folder.out).toContain("skipped lib.min.js: minified file");
		expect(run("ok.css", "lib.min.js").code).toBe(2);
	});

	test("files that hold no UI are left out without a note", () => {
		write("README.md", "# x");
		write("data.json", "{}");
		const { code, out } = run();
		expect(code).toBe(0);
		expect(out).toEndWith("0 skipped.");
	});
});
