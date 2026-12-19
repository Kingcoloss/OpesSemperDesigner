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
	["unterminated everything", "u.html", `<a href="${"<".repeat(N)}{\`/*`],
];

describe("hostile input", () => {
	test.each(HOSTILE)("%s does not crash the scan", (_label, path, text) => {
		const started = performance.now();
		const report = scanSources([{ path, text }], { threshold: "P1" });
		expect(report.scanned).toBe(1);
		expect(performance.now() - started).toBeLessThan(5_000);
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
