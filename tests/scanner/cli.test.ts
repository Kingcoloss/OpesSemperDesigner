import { describe, expect, test } from "bun:test";
import { resolve } from "node:path";
import { runScanCli } from "../../src/infrastructure/cli/scan-cli.ts";

const FIXTURES = resolve(import.meta.dir, "../fixtures/scanner");

function run(argv: string[], cwd = FIXTURES) {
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

describe("opessemper-scan", () => {
	test("exit 0 when nothing reaches the threshold", () => {
		expect(run(["clean"]).code).toBe(0);
		expect(run(["CMP-11/fail.css"]).code).toBe(0);
	});

	test("exit 1 on a finding at or above the threshold", () => {
		expect(run(["FLR-03/fail.tsx"]).code).toBe(1);
		expect(run(["CMP-11/fail.css", "--threshold", "P2"]).code).toBe(1);
	});

	test("scans the current directory by default and skips dot and build directories", () => {
		const result = run(["--format", "json"]);
		const report = JSON.parse(result.out);
		expect(report.scanned).toBeGreaterThan(20);
		expect(
			report.findings.some(
				(f: { file: string }) => f.file === "FLR-02/fail.css",
			),
		).toBe(true);
	});

	test("json and sarif formats", () => {
		expect(
			JSON.parse(run(["FLR-05/fail.tsx", "--format", "json"]).out).findings[0]
				.ruleId,
		).toBe("FLR-05");
		expect(
			JSON.parse(run(["FLR-05/fail.tsx", "--format", "sarif"]).out).version,
		).toBe("2.1.0");
	});

	test.each([
		[["--format", "xml"]],
		[["--threshold", "P9"]],
		[["--threshold"]],
		[["--bogus"]],
		[["hook", "src"]],
	])("usage errors exit 2: %p", (argv) => {
		expect(run(argv).code).toBe(2);
	});

	test("a missing path exits 2", () => {
		const result = run(["does-not-exist"]);
		expect(result.code).toBe(2);
		expect(result.err).toContain("does-not-exist");
	});

	test("nothing to scan exits 2 and says so", () => {
		const result = run(["../sarif"]);
		expect(result.code).toBe(2);
		expect(result.out).toStartWith("NOTHING SCANNED");
	});

	test("--help prints usage", () => {
		const result = run(["--help"]);
		expect(result.code).toBe(0);
		expect(result.out).toContain("opessemper-ignore RULE-ID: reason");
	});
});
