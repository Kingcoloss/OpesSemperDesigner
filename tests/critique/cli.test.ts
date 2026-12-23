import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import critiqueSchema from "../../schemas/critique-report.v1.schema.json" with {
	type: "json",
};
import { CRITIQUE_TOOL } from "../../src/adapters/reporters/tool.ts";
import { AjvSchemaValidator } from "../../src/adapters/validation/ajv-schema-validator.ts";
import { runCritiqueCli } from "../../src/infrastructure/cli/critique-cli.ts";
import type { LauncherFactory } from "../../src/infrastructure/visual/capture.ts";
import { fakeLauncher } from "../visual/fakes.ts";
import { finding, review } from "./fixtures.ts";

const ROOT = resolve(import.meta.dir, "../..");
const DESIGN = readFileSync(
	resolve(ROOT, "tests/fixtures/design-contract/valid/full.md"),
	"utf8",
);
const validator = new AjvSchemaValidator();

let cwd: string;
beforeEach(() => {
	cwd = mkdtempSync(join(tmpdir(), "opessemper-critique-"));
	writeFileSync(join(cwd, "page.html"), "<h1>Hi</h1>");
	writeFileSync(join(cwd, "DESIGN.md"), DESIGN);
});
afterEach(() => rmSync(cwd, { recursive: true, force: true }));

async function run(
	argv: string[],
	factory: LauncherFactory = () => fakeLauncher(),
) {
	const out: string[] = [];
	const err: string[] = [];
	const code = await runCritiqueCli(
		argv,
		{
			stdout: (t) => out.push(t),
			stderr: (t) => err.push(t),
			cwd,
			env: {},
		},
		factory,
	);
	return { code, stdout: out.join("\n"), stderr: err.join("\n") };
}

const dir = (name = "page") => join(cwd, ".opessemper/critique", name);
const stored = (name?: string) =>
	JSON.parse(readFileSync(join(dir(name), "critique.json"), "utf8"));
function answer(overrides: Parameters<typeof review>[0] = {}, name?: string) {
	const { packetId } = stored(name).open;
	writeFileSync(
		join(cwd, "review.json"),
		JSON.stringify({ ...review(overrides), packetId }),
	);
}

describe("opessemper-critique", () => {
	test("packet, record, report: a pass", async () => {
		const packet = await run(["packet", "page.html"]);
		expect(packet).toMatchObject({ code: 0, stderr: "" });
		expect(packet.stdout).toContain(
			".opessemper/critique/page/round-1/packet.md",
		);
		const text = readFileSync(join(dir(), "round-1/packet.md"), "utf8");
		for (const width of [390, 768, 1280, 1440]) {
			expect(text).toContain(`round-1/page-${width}.png`);
			expect(existsSync(join(dir(), `round-1/page-${width}.png`))).toBe(true);
		}
		expect(text).toContain(DESIGN.trim().split("\n")[1] ?? "?");
		answer();
		const done = await run(["record", "page", "review.json"]);
		expect(done.code).toBe(0);
		expect(done.stdout).toContain("PASS in round 1");
		const json = await run(["report", "page", "--format", "json"]);
		expect(json.code).toBe(0);
		const record = JSON.parse(json.stdout);
		expect(validator.validate(critiqueSchema, record)).toEqual({ ok: true });
		expect(record).toMatchObject({ status: "passed", target: "page.html" });
	});

	test("three weak rounds stop and report what remains", async () => {
		for (const round of [1, 2, 3]) {
			expect((await run(["packet", "page.html"])).code).toBe(0);
			expect(validator.validate(critiqueSchema, stored())).toEqual({
				ok: true,
			});
			answer({ findings: [finding("LAY-01", { dimension: "hierarchy" })] });
			const { code, stdout } = await run(["record", "page", "review.json"]);
			expect(code).toBe(1);
			expect(stdout).toContain(
				round < 3 ? `packet for round ${round + 1} of 3` : "STOPPED after 3",
			);
			expect(stdout).toContain("P1 LAY-01 [hierarchy, reviewer]");
			expect(stdout).toContain("reviewer gave 4, capped by a finding");
		}
		const fourth = await run(["packet", "page.html"]);
		expect(fourth.code).toBe(2);
		expect(fourth.stderr).toContain("used all 3 rounds");
		expect(existsSync(join(dir(), "round-4"))).toBe(false);
		expect((await run(["report", "page"])).stdout).toContain("what remains");
	});

	test("no browser still gives a packet, but the round cannot pass", async () => {
		const { code, stdout } = await run(["packet", "page.html"], () =>
			fakeLauncher({ launchFails: "No usable Chrome" }),
		);
		expect(code).toBe(0);
		expect(stdout).toContain("blocks a pass: Visual verification incomplete");
		answer();
		const done = await run(["record", "page", "review.json"]);
		expect(done.code).toBe(1);
		expect(done.stdout).toContain("Visual verification incomplete");
	});

	test("a refused review records nothing and uses no round", async () => {
		await run(["packet", "page.html"]);
		const before = stored();
		for (const text of [
			"All good!",
			JSON.stringify({ ...review() }),
			"x".repeat(256 * 1024 + 1),
		]) {
			writeFileSync(join(cwd, "review.json"), text);
			expect((await run(["record", "page", "review.json"])).code).toBe(2);
		}
		expect((await run(["record", "page", "missing.json"])).code).toBe(2);
		expect(stored()).toEqual(before);
	});

	test("a damaged or foreign record is refused and left alone", async () => {
		await run(["packet", "page.html"]);
		const path = join(dir(), "critique.json");
		for (const text of ["{", '{"rounds":[]}']) {
			writeFileSync(path, text);
			for (const argv of [
				["packet", "page.html"],
				["record", "page", "review.json"],
				["report", "page"],
			]) {
				const { code, stderr } = await run(argv);
				expect(code).toBe(2);
				expect(stderr).toContain("not a record this version can read");
			}
			expect(readFileSync(path, "utf8")).toBe(text);
		}
	});

	test("--url needs --source, accepts loopback only and scans the source", async () => {
		writeFileSync(join(cwd, "app.css"), "a:focus{outline:0}");
		const url = ["packet", "--url", "http://localhost:5173/app"];
		expect((await run(url)).code).toBe(2);
		const ok = await run([...url, "--source", "app.css"]);
		expect(ok.code).toBe(0);
		expect(
			stored("localhost_5173_app").open.evidence.findings[0],
		).toMatchObject({
			ruleId: "FLR-02",
			source: "tool",
			dimension: "accessibility",
		});
		const remote = await run([
			"packet",
			"--url",
			"https://example.com/",
			"--source",
			"app.css",
		]);
		expect(remote.code).toBe(2);
	});

	test("every file given with --source reaches the reviewer, also when the scanner cannot read it", async () => {
		writeFileSync(join(cwd, "app.js"), "app.innerHTML = `<p>x</p>`;");
		writeFileSync(join(cwd, "theme.less"), "a{}");
		writeFileSync(join(cwd, "big.js"), "x".repeat(1024 * 1024 + 1));
		symlinkSync(join(cwd, "app.js"), join(cwd, "link.js"));
		const sources = ["page.html", "app.js", "theme.less", "big.js", "link.js"];
		const { code } = await run([
			"packet",
			"page.html",
			...sources.flatMap((s) => ["--source", s]),
		]);
		expect(code).toBe(0);
		const text = readFileSync(join(dir(), "round-1/packet.md"), "utf8");
		const listed = text.slice(
			text.indexOf("Source files"),
			text.indexOf("Findings the tools already made"),
		);
		expect(listed).toContain("- app.js\n");
		expect(listed).toContain("- theme.less\n");
		expect(listed).toContain("- big.js\n");
		// Links are not followed: one could point outside the project.
		expect(listed).not.toContain("link.js");
		expect(text).toContain("Not scanned: theme.less (unsupported file type)");
		answer();
		expect((await run(["record", "page", "review.json"])).code).toBe(0);
	});

	test("a large folder does not push a named file off the reviewer's list", async () => {
		mkdirSync(join(cwd, "lib"));
		for (let i = 0; i < 201; i++)
			writeFileSync(join(cwd, "lib", `m${i}.ts`), "export {};");
		writeFileSync(join(cwd, "z.js"), "f(`<p>x</p>`);");
		const { stdout } = await run([
			"packet",
			"page.html",
			...["--source", "lib", "--source", "z.js"],
		]);
		const text = readFileSync(join(dir(), "round-1/packet.md"), "utf8");
		expect(text).toContain("- z.js\n");
		expect(text).toContain("- and 2 more files, not listed");
		expect(stdout).toContain("2 source files are not listed for the reviewer");
	});

	test("missing DESIGN.md is PRC-02; a named one must exist", async () => {
		rmSync(join(cwd, "DESIGN.md"));
		await run(["packet", "page.html"]);
		expect(
			stored().open.evidence.findings.map((f: { ruleId: string }) => f.ruleId),
		).toEqual(["PRC-02"]);
		const named = await run(["packet", "page.html", "--design", "nope.md"]);
		expect(named.code).toBe(2);
	});

	test("names cannot leave the critique folder; odd file names get a safe one", async () => {
		for (const name of ["..", "../x", "a/b", ".hidden", "-x", ""]) {
			expect((await run(["packet", "page.html", "--name", name])).code).toBe(2);
			expect((await run(["report", name])).code).toBe(2);
		}
		writeFileSync(join(cwd, "-odd.html"), "<p>x</p>");
		const { stdout } = await run(["packet", "./-odd.html"]);
		expect(stdout).toContain("record page_-odd <review.json>");
	});

	test("usage errors are exit 2", async () => {
		for (const argv of [
			[],
			["packet"],
			["packet", "a.html", "b.html"],
			["packet", "page.html", "--format", "json"],
			["packet", "page.html", "--url", "http://localhost:1/"],
			["packet", "missing.html"],
			["record", "page"],
			["record", "page", "r.json", "--name", "x"],
			["report", "page", "--format", "sarif"],
			["report", "page"],
			["approve", "page"],
		]) {
			expect((await run(argv)).code).toBe(2);
		}
		expect((await run(["--help"])).code).toBe(0);
	});

	test("the tool version matches package.json", () => {
		const pkg = JSON.parse(readFileSync(resolve(ROOT, "package.json"), "utf8"));
		expect(CRITIQUE_TOOL.version).toBe(pkg.version);
	});
});
