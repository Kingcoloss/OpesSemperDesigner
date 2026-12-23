import { describe, expect, test } from "bun:test";
import { scanSources } from "../../src/application/use-cases/scan-sources.ts";

// Regression tests: each of these overflowed the call stack before the depth limits were added.
const N = 50_000;
const HOSTILE: readonly [string, string, string][] = [
	[
		"nested template literals",
		"x.tsx",
		`const a = <div className={\`${"${`".repeat(N)}\`} />;`,
	],
	["nested JSX", "y.tsx", `const a = ${"<i>".repeat(N)};`],
	["nested CSS blocks", "z.css", `${"a{".repeat(N)}outline:none`],
	[
		"nested :not()",
		"s.css",
		`a${":not(a".repeat(N)}${")".repeat(N)}:focus{outline:none}`,
	],
	[
		"nested :is()",
		"t.css",
		`${":is(".repeat(N)}a${")".repeat(N)}{outline:none}`,
	],
	["nested template literals in a script", "v.js", `x = \`${"${`".repeat(N)}`],
	["nested brackets around strings", "w.ts", `${"('<a>' + ".repeat(N)}`],
	[
		"nested template scripts",
		"n.html",
		'<script type="text/template">'.repeat(N / 2),
	],
	["unterminated everything", "u.html", `<a href="${"<".repeat(N)}{\`/*`],
];

describe("hostile input", () => {
	test.each(HOSTILE)("%s does not crash the scan", (_label, path, text) => {
		const started = performance.now();
		const report = scanSources([{ path, text }], { threshold: "P1" });
		expect(report.scanned).toBe(1);
		expect(performance.now() - started).toBeLessThan(5_000);
	});

	// Regression tests for CodeQL js/polynomial-redos on PR #5: these took seconds (quadratic) before the fix.
	const SPACES = " ".repeat(100_000);
	test.each([
		[
			"spaces after a comment end in an ignore comment",
			"r.css",
			`a{outline:none} /* opessemper-ignore FLR-02: r */${SPACES}x\n`,
		],
		[
			"spaces inside a streaming call",
			"q.tsx",
			`const r = s.getReader(${SPACES});\nexport const A = () => <div>{t}</div>;\n`,
		],
		[
			"many HTML comments (each comment end is found in one pass)",
			"p.html",
			`${"<!---->".repeat(150_000)}<div onclick="go()">a</div>`,
		],
		[
			"many short strings and one late escape",
			"m.js",
			`${"f('<p>');".repeat(100_000)}'\\n'`,
		],
		[
			"one long chain of joined strings",
			"j.js",
			`x = ${"'<i>' + y + ".repeat(60_000)}'\\n'`,
		],
		["one long escaped string", "e.js", `x = "${'\\"<b>'.repeat(150_000)}"`],
	])("%s is scanned in linear time", (_label, path, text) => {
		const started = performance.now();
		scanSources([{ path, text }], { threshold: "P1" });
		expect(performance.now() - started).toBeLessThan(1_000);
	});

	test("a file cut short by the depth limit is listed as skipped", () => {
		const [, path, text] = HOSTILE[2] ?? ["", "", ""];
		const report = scanSources([{ path, text }], { threshold: "P1" });
		expect(report.skipped).toEqual([
			{
				path: "z.css",
				reason: "nested deeper than 256 levels; the deeper part was not read",
			},
		]);
	});
});
