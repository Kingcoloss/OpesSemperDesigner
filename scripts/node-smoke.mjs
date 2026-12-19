// Proves the built package and CLI run on Node (instructions A3.17).
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
	contrastRatio,
	failsAt,
	parseColor,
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
console.log("node smoke: ok");
