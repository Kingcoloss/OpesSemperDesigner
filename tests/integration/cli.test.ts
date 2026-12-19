import { describe, expect, test } from "bun:test";
import { runDesignContractCli } from "../../src/infrastructure/cli/design-contract-cli.ts";

function run(argv: string[]) {
	const out: string[] = [];
	const err: string[] = [];
	const code = runDesignContractCli(argv, {
		stdout: (t) => out.push(t),
		stderr: (t) => err.push(t),
	});
	return { code, out: out.join("\n"), err: err.join("\n") };
}

const LOW_CONTRAST = "tests/fixtures/design-contract/invalid/low-contrast.md";

describe("opessemper-design CLI", () => {
	test("check passes a valid contract with exit 0", () => {
		const result = run([
			"check",
			"tests/fixtures/design-contract/valid/full.md",
		]);
		expect(result.code).toBe(0);
		expect(result.out).toContain("PASS");
	});

	test("contrast below WCAG 2 AA exits 1 at any threshold", () => {
		for (const threshold of ["P0", "P1", "P2", "P3"]) {
			const result = run(["check", LOW_CONTRAST, "--threshold", threshold]);
			expect(result.code).toBe(1);
			expect(result.out).toContain("FLR-01");
		}
	});

	test("the upstream linter only warns on the same file (why our check is the gate)", () => {
		const upstream = Bun.spawnSync([
			"./node_modules/.bin/designmd",
			"lint",
			LOW_CONTRAST,
		]);
		expect(upstream.exitCode).toBe(0);
		expect(JSON.parse(upstream.stdout.toString()).summary.errors).toBe(0);
	});

	test("json output carries findings and the pinned spec", () => {
		const result = run(["check", LOW_CONTRAST, "--format", "json"]);
		const report = JSON.parse(result.out);
		expect(report.pass).toBe(false);
		expect(report.findings[0].ruleId).toBe("FLR-01");
		expect(report.spec.commit).toBe("326ec860e51fce0241ce4d750df0fe880a374759");
		expect(report.contract).toBeUndefined();
	});

	test("export writes DTCG JSON", () => {
		const result = run([
			"export",
			"tests/fixtures/design-contract/valid/minimal.md",
			"--format",
			"dtcg",
		]);
		expect(result.code).toBe(0);
		expect(JSON.parse(result.out).color.primary.$value.hex).toBe("#2b2d42");
	});

	test("export refuses an unreadable contract", () => {
		const result = run([
			"export",
			"tests/fixtures/design-contract/invalid/unknown-key.md",
		]);
		expect(result.code).toBe(1);
		expect(result.err).toContain("not an allowed key");
	});

	test.each([
		[[]],
		[["lint", "x.md"]],
		[["check"]],
		[["check", "x.md", "--threshold", "P9"]],
		[["check", "x.md", "--format", "sarif"]],
		[["check", "x.md", "--bogus", "1"]],
	])("usage errors exit 2: %p", (argv) => {
		expect(run(argv).code).toBe(2);
	});

	test("a missing file exits 2", () => {
		expect(run(["check", "does-not-exist.md"]).code).toBe(2);
	});
});
