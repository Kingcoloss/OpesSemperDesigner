// Proves the built package and CLI run on Node (instructions A3.17).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";
import {
	contrastRatio,
	DomPurifySanitizer,
	failsAt,
	PREVIEW_CSP_HEADER,
	parseColor,
	prepareGeneratedUi,
	scanSources,
	severityFromRisk,
} from "../dist/index.js";

assert.equal(failsAt("P1"), true);
assert.equal(severityFromRisk(3, 5), "P0");
const white = parseColor("#ffffff");
const black = parseColor("oklch(0% 0 0)");
assert.ok(white.ok && black.ok);
const ratio = contrastRatio(white.color, black.color);
assert.ok(ratio.ok && Math.abs(ratio.ratio - 21) < 1e-6);

const cli = "dist/infrastructure/cli/main.js";
const pass = spawnSync("node", [
	cli,
	"check",
	"tests/fixtures/design-contract/valid/full.md",
]);
assert.equal(pass.status, 0, pass.stderr.toString());
const fail = spawnSync("node", [
	cli,
	"check",
	"skills/anti-slop-design/assets/DESIGN.md",
]);
assert.equal(fail.status, 1, "the unfilled template must fail the check");
const exported = spawnSync("node", [
	cli,
	"export",
	"tests/fixtures/design-contract/valid/full.md",
]);
assert.equal(exported.status, 0);
assert.ok(JSON.parse(exported.stdout.toString()).color.primary);
// M3 scanner: zero-dependency bundle, exit codes 0/1/2, SARIF, hook.
const scan = "dist/infrastructure/cli/scan-main.js";
assert.ok(
	!/dompurify|ajv|yaml/i.test(readFileSync(scan, "utf8")),
	"the scanner bundle must not contain third-party code",
);
const run = (args, input) => spawnSync("node", [scan, ...args], { input });
assert.equal(run(["tests/fixtures/scanner/clean"]).status, 0);
assert.equal(run(["tests/fixtures/scanner/FLR-03/fail.tsx"]).status, 1);
assert.equal(
	run(["tests/fixtures/sarif"]).status,
	2,
	"nothing scanned is exit 2",
);
const sarif = run([
	"tests/fixtures/scanner/FLR-05/fail.tsx",
	"--format",
	"sarif",
]);
assert.equal(JSON.parse(sarif.stdout.toString()).version, "2.1.0");
const hook = run(
	["hook"],
	JSON.stringify({
		hook_event_name: "PostToolUse",
		cwd: process.cwd(),
		tool_input: { file_path: "tests/fixtures/scanner/FLR-03/fail.tsx" },
	}),
);
assert.equal(hook.status, 0);
assert.equal(JSON.parse(hook.stdout.toString()).decision, "block");
assert.equal(
	scanSources([{ path: "a.css", text: "a:focus{outline:0}" }], {
		threshold: "P1",
	}).pass,
	false,
);

// G2: sanitizer and CSP gate on Node with jsdom.
const prepared = prepareGeneratedUi(
	{
		ok: true,
		text: '<img src=x onerror="alert(1)"><p>ok</p>',
		model: "smoke",
		usage: { inputTokens: 0, outputTokens: 0 },
	},
	new DomPurifySanitizer(new JSDOM("").window),
);
assert.ok(prepared.ok && !prepared.document.includes("onerror"));
assert.ok(prepared.document.includes("<p>ok</p>"));
assert.equal(prepared.csp, PREVIEW_CSP_HEADER);
console.log("node smoke: ok");
