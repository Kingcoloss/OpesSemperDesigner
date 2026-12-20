import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
	existsSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import { VISUAL_TOOL } from "../../src/adapters/reporters/tool.ts";
import {
	type LauncherFactory,
	runVisualCli,
} from "../../src/infrastructure/cli/visual-cli.ts";
import { fakeLauncher } from "./fakes.ts";

const ROOT = resolve(import.meta.dir, "../..");
const validate = new Ajv2020({ allErrors: true, strict: true }).compile(
	JSON.parse(
		readFileSync(resolve(ROOT, "schemas/visual-report.v1.schema.json"), "utf8"),
	),
);

let cwd: string;
beforeEach(() => {
	cwd = mkdtempSync(join(tmpdir(), "opessemper-visual-"));
	writeFileSync(join(cwd, "page.html"), "<h1>Hi</h1>");
});
afterEach(() => rmSync(cwd, { recursive: true, force: true }));

async function run(
	argv: string[],
	factory: LauncherFactory = () => fakeLauncher(),
	env: Record<string, string> = {},
) {
	const out: string[] = [];
	const err: string[] = [];
	const code = await runVisualCli(
		argv,
		{
			stdout: (t) => out.push(t),
			stderr: (t) => err.push(t),
			cwd,
			env,
		},
		factory,
	);
	return { code, stdout: out.join("\n"), stderr: err.join("\n") };
}

describe("opessemper-visual", () => {
	test("writes one PNG per width and exits 0", async () => {
		const { code, stdout } = await run(["page.html", "--format", "json"]);
		expect(code).toBe(0);
		const json = JSON.parse(stdout);
		expect(validate(json)).toBe(true);
		expect(
			json.captures.map((c: { screenshot: string }) => c.screenshot),
		).toEqual(
			[390, 768, 1280, 1440].map((w) => `.opessemper/visual/page-${w}.png`),
		);
		for (const c of json.captures)
			expect(existsSync(join(cwd, c.screenshot))).toBe(true);
	});

	test("no browser is exit 2 with an explicit incomplete result, never a pass", async () => {
		const factory = () => fakeLauncher({ launchFails: "No usable Chrome" });
		const json = await run(["page.html", "--format", "json"], factory);
		expect(json.code).toBe(2);
		const report = JSON.parse(json.stdout);
		expect(validate(report)).toBe(true);
		expect(report).toMatchObject({ verification: "incomplete", pass: false });
		const text = await run(["page.html"], factory);
		expect(text.code).toBe(2);
		expect(text.stdout).toStartWith("VISUAL VERIFICATION INCOMPLETE");
		expect(existsSync(join(cwd, ".opessemper"))).toBe(false);
	});

	test("a finding is exit 1", async () => {
		const { code, stdout } = await run(["page.html"], () =>
			fakeLauncher({ contentWidth: (v) => v.width + 1 }),
		);
		expect(code).toBe(1);
		expect(stdout).toContain("P0 FLR-11");
		expect(stdout).toContain("FAIL: 4 screenshots");
	});

	test("--browser, then OPESSEMPER_BROWSER, choose the binary", async () => {
		const seen: (string | undefined)[] = [];
		const factory: LauncherFactory = (options) => {
			seen.push(options.executablePath);
			return fakeLauncher();
		};
		await run(["page.html"], factory, { OPESSEMPER_BROWSER: "/env/chrome" });
		await run(["page.html", "--browser", "/flag/chrome"], factory, {
			OPESSEMPER_BROWSER: "/env/chrome",
		});
		await run(["page.html"], factory);
		expect(seen).toEqual(["/env/chrome", "/flag/chrome", undefined]);
	});

	test("refuses to write screenshots outside the current directory", async () => {
		for (const out of ["../elsewhere", "/tmp", ".."]) {
			const { code, stderr } = await run(["page.html", "--out", out]);
			expect(code).toBe(2);
			expect(stderr).toContain("--out must be inside the current directory");
		}
		expect((await run(["page.html", "--out", "..shots"])).code).toBe(0);
	});

	test("unreadable and oversized input are incomplete, not rendered", async () => {
		const missing = await run(["nope.html"]);
		expect(missing.code).toBe(2);
		expect(missing.stdout).toContain("Cannot read");
		writeFileSync(join(cwd, "big.html"), "x".repeat(256 * 1024 + 1));
		let launched = false;
		const big = await run(["big.html"], () => {
			launched = true;
			return fakeLauncher();
		});
		expect(big.code).toBe(2);
		expect(big.stdout).toContain("larger than 262144 bytes");
		expect(launched).toBe(false);
	});

	test("usage errors are exit 2", async () => {
		for (const argv of [
			[],
			["a.html", "b.html"],
			["page.html", "--format", "sarif"],
			["page.html", "--out"],
			["page.html", "--bogus"],
		]) {
			expect((await run(argv)).code).toBe(2);
		}
		expect((await run(["--help"])).code).toBe(0);
	});

	test("file names cannot steer the screenshot path", async () => {
		writeFileSync(join(cwd, "..x y.html"), "<p>x</p>");
		const { stdout } = await run(["..x y.html", "--format", "json"]);
		expect(JSON.parse(stdout).captures[0].screenshot).toBe(
			".opessemper/visual/page-390.png",
		);
	});

	test("the tool version matches package.json", () => {
		const pkg = JSON.parse(readFileSync(resolve(ROOT, "package.json"), "utf8"));
		expect(VISUAL_TOOL.version).toBe(pkg.version);
	});
});
