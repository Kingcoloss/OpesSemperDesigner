// Proves the built package and CLI run on Node (instructions A3.17).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, rmSync, writeFileSync } from "node:fs";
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
const prepared = await prepareGeneratedUi(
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

// M4 visual check: incomplete without a browser (exit 2), four screenshots with one (CI has Google Chrome).
const visual = "dist/infrastructure/cli/visual-main.js";
const page = "tests/fixtures/visual/app.html";
const noBrowser = spawnSync("node", [
	visual,
	page,
	"--browser",
	"/nonexistent/chrome",
]);
assert.equal(noBrowser.status, 2);
assert.match(noBrowser.stdout.toString(), /VISUAL VERIFICATION INCOMPLETE/);
const shot = spawnSync("node", [
	visual,
	page,
	"--format",
	"json",
	"--out",
	".opessemper/node-smoke",
]);
assert.equal(shot.status, 0, `${shot.stdout}${shot.stderr}`);
assert.deepEqual(
	JSON.parse(shot.stdout.toString()).captures.map((c) => c.width),
	[390, 768, 1280, 1440],
);
// ADR-0007: --url against a local server on Node (the server and the CLI both run on Node here).
const { createServer } = await import("node:http");
const devServer = createServer((_request, response) => {
	response.writeHead(200, { "content-type": "text/html" });
	response.end(
		"<!doctype html><p id=x></p><script>x.textContent='ok'</script>",
	);
});
await new Promise((done) => devServer.listen(0, "127.0.0.1", done));
const { port } = devServer.address();
const { spawn } = await import("node:child_process");
const urlRun = await new Promise((done) => {
	const child = spawn("node", [
		visual,
		"--url",
		`http://127.0.0.1:${port}/`,
		"--format",
		"json",
		"--out",
		".opessemper/node-smoke",
	]);
	let out = "";
	child.stdout.on("data", (chunk) => {
		out += chunk;
	});
	child.on("close", (status) => done({ status, out }));
});
devServer.close();
assert.equal(urlRun.status, 0, urlRun.out);
assert.equal(JSON.parse(urlRun.out).mode, "url");

// M5 critique: packet with real screenshots, then a refused and an accepted review.
const critique = "dist/infrastructure/cli/critique-main.js";
const critiqueDir = ".opessemper/critique/node-smoke";
rmSync(critiqueDir, { recursive: true, force: true });
const packet = spawnSync("node", [
	critique,
	"packet",
	page,
	"--name",
	"node-smoke",
	"--design",
	"tests/fixtures/design-contract/valid/full.md",
]);
assert.equal(packet.status, 0, `${packet.stdout}${packet.stderr}`);
assert.ok(!packet.stdout.toString().includes("blocks a pass"), packet.stdout);
const example = JSON.parse(
	/```json\n([\s\S]*?)\n```/.exec(
		readFileSync(`${critiqueDir}/round-1/packet.md`, "utf8"),
	)[1],
);
const reviewFile = `${critiqueDir}/review.json`;
const record = (review) => {
	writeFileSync(reviewFile, JSON.stringify(review));
	return spawnSync("node", [critique, "record", "node-smoke", reviewFile]);
};
assert.equal(record({ ...example, pass: true }).status, 2);
const reviewed = record(example);
assert.equal(reviewed.status, 1, reviewed.stderr.toString());
assert.match(reviewed.stdout.toString(), /REVISE/);
console.log("node smoke: ok");
