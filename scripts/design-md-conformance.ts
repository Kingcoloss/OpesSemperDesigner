// Conformance check only (ADR-0003): the pinned upstream linter must report zero errors on our
// template and valid fixtures. Its warnings are printed, not enforced; our own checker is the gate.
import { readdirSync } from "node:fs";
import { join } from "node:path";

const FIXTURES = "tests/fixtures/design-contract/valid";
const files = [
	"skills/anti-slop-design/assets/DESIGN.md",
	...readdirSync(FIXTURES)
		.filter((name) => name.endsWith(".md"))
		.map((name) => join(FIXTURES, name)),
];

let failed = 0;
for (const file of files) {
	const run = Bun.spawnSync(["./node_modules/.bin/designmd", "lint", file]);
	const report = JSON.parse(run.stdout.toString()) as {
		summary: { errors: number; warnings: number };
	};
	const ok = run.exitCode === 0 && report.summary.errors === 0;
	if (!ok) failed++;
	console.log(
		`${ok ? "ok  " : "FAIL"} ${file}: ${report.summary.errors} errors, ${report.summary.warnings} warnings (@google/design.md lint)`,
	);
}
process.exit(failed === 0 ? 0 : 1);
