import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { scanSources } from "../../src/application/use-cases/scan-sources.ts";

const FIXTURES = resolve(import.meta.dir, "../fixtures/scanner");

function load(rel: string) {
	const abs = join(FIXTURES, rel);
	const paths = statSync(abs).isDirectory()
		? readdirSync(abs).map((name) => join(abs, name))
		: [abs];
	return paths.map((p) => ({
		path: relative(FIXTURES, p).split("\\").join("/"),
		text: readFileSync(p, "utf8"),
	}));
}

function scan(rel: string) {
	return scanSources(load(rel), { threshold: "P3" });
}

// Exit criterion M3: one failing-then-passing fixture per rule.
const CASES: readonly [string, readonly string[], readonly string[]][] = [
	[
		"FLR-02",
		["FLR-02/fail.css", "FLR-02/fail.tsx"],
		["FLR-02/pass.css", "FLR-02/pass.tsx"],
	],
	[
		"FLR-03",
		["FLR-03/fail.tsx", "FLR-03/fail.vue", "FLR-03/fail.html"],
		["FLR-03/pass.tsx", "FLR-03/pass.svelte"],
	],
	[
		"FLR-04",
		["FLR-04/fail.css", "FLR-04/fail.tsx"],
		["FLR-04/pass.css", "FLR-04/pass.tsx", "FLR-04/global-reset"],
	],
	[
		"FLR-05",
		["FLR-05/fail.css", "FLR-05/fail.tsx"],
		["FLR-05/pass.css", "FLR-05/pass.tsx"],
	],
	["CMP-03", ["CMP-03/fail.tsx"], ["CMP-03/pass.tsx"]],
	[
		"CMP-11",
		["CMP-11/fail.css", "CMP-11/fail.tsx"],
		["CMP-11/pass.css", "CMP-11/pass.tsx"],
	],
];

describe.each(CASES)("%s", (rule, failing, passing) => {
	test.each(failing.map((f) => [f]))("reports %s", (fixture) => {
		const report = scan(fixture);
		expect(report.findings.map((f) => f.ruleId)).toContain(rule);
		expect(report.findings.every((f) => f.ruleId === rule)).toBe(true);
	});
	test.each(passing.map((f) => [f]))("passes %s", (fixture) => {
		const report = scan(fixture);
		expect(report.findings).toEqual([]);
		expect(report.scanned).toBeGreaterThan(0);
	});
});

describe("findings", () => {
	test("carry rule metadata and 1-based positions", () => {
		const [finding] = scan("FLR-02/fail.css").findings;
		expect(finding).toMatchObject({
			ruleId: "FLR-02",
			severity: "P0",
			tier: "floor",
			location: { file: "FLR-02/fail.css", line: 3, column: 2 },
		});
		expect(finding?.fix).toContain(":focus-visible");
	});

	test("a highest-risk flow raises the severity one level", () => {
		const [finding] = scan("checkout").findings;
		expect(finding?.ruleId).toBe("CMP-11");
		expect(finding?.severity).toBe("P1");
		expect(finding?.message).toContain("Raised from P2");
	});

	test("the global reduced-motion reset only counts when it is scanned", () => {
		expect(scan("FLR-04/global-reset/card.css").findings[0]?.ruleId).toBe(
			"FLR-04",
		);
		expect(scan("FLR-04/global-reset").findings).toEqual([]);
	});

	test("a live region in another scanned component satisfies CMP-03", () => {
		const files = [
			...load("CMP-03/fail.tsx"),
			{ path: "Log.tsx", text: '<div role="log">{children}</div>' },
		];
		expect(scanSources(files, { threshold: "P3" }).findings).toEqual([]);
	});

	test("an element with a spread is not judged on attributes it may receive", () => {
		const files = [
			{ path: "a.tsx", text: "const x = <div {...props} onClick={go} />;" },
		];
		expect(scanSources(files, { threshold: "P3" }).findings).toEqual([]);
	});

	test("zero scanned files is not a pass", () => {
		const report = scanSources([{ path: "notes.md", text: "# x" }], {
			threshold: "P1",
		});
		expect(report.scanned).toBe(0);
		expect(report.pass).toBe(false);
		expect(report.skipped).toEqual([
			{ path: "notes.md", reason: "unsupported file type" },
		]);
	});

	test("the threshold decides pass or fail", () => {
		const files = load("CMP-11/fail.css");
		expect(scanSources(files, { threshold: "P1" }).pass).toBe(true);
		expect(scanSources(files, { threshold: "P2" }).pass).toBe(false);
	});
});

describe("ignore comments", () => {
	const report = scan("ignore/recorded.tsx");

	test("a directive with a rule id and reason suppresses its own line and the next", () => {
		expect(report.suppressed.map((s) => s.finding.location?.line)).toEqual([
			5, 6,
		]);
		expect(report.suppressed[0]?.reason).toContain("Esc and the Close button");
	});

	test("a directive without a reason or with an unknown rule suppresses nothing", () => {
		expect(
			report.findings
				.filter((f) => f.ruleId === "FLR-03")
				.map((f) => f.location?.line),
		).toEqual([8, 10]);
		const problems = report.findings.filter((f) => f.ruleId === "IGN-01");
		expect(problems.map((f) => f.location?.line)).toEqual([7, 9]);
		expect(problems[1]?.message).toContain("FLR-99");
	});

	test("a directive works in a file with Windows line endings", () => {
		const text =
			"a {\r\n  outline: none; /* opessemper-ignore FLR-02: focus ring is drawn by the parent */\r\n}\r\n";
		const crlf = scanSources([{ path: "crlf.css", text }], {
			threshold: "P3",
		});
		expect(crlf.findings).toEqual([]);
		expect(crlf.suppressed.map((s) => s.reason)).toEqual([
			"focus ring is drawn by the parent",
		]);
	});

	test("the comment end is not part of the reason, including --!>", () => {
		const text = [
			"<!-- opessemper-ignore FLR-03: kiosk demo, keyboard not used --!>",
			'<div onclick="go()">A</div>',
			"<!-- opessemper-ignore FLR-03: kiosk demo, keyboard not used -->",
			'<div onclick="go()">B</div>',
		].join("\n");
		const html = scanSources([{ path: "k.html", text }], { threshold: "P3" });
		expect(html.findings).toEqual([]);
		expect(html.suppressed.map((s) => s.reason)).toEqual([
			"kiosk demo, keyboard not used",
			"kiosk demo, keyboard not used",
		]);
	});

	test("a file directive covers every finding of that rule in the file", () => {
		const file = scan("ignore/whole-file.css");
		expect(file.findings).toEqual([]);
		expect(file.suppressed.map((s) => s.finding.ruleId)).toEqual(["FLR-04"]);
	});
});
