import {
	type ScanReport,
	scanVerdict,
} from "../../application/use-cases/scan-sources.ts";
import { SEVERITIES } from "../../domain/severity.ts";

const VERDICT = {
	pass: "PASS",
	fail: "FAIL",
	incomplete: "INCOMPLETE",
	nothing: "NOTHING SCANNED",
} as const;

/** Human-readable report: one block per finding, then a summary line that states what was not scanned. */
export function formatScanText(report: ScanReport): string {
	const lines: string[] = [];
	for (const f of report.findings) {
		const where = f.location
			? `${f.location.file}:${f.location.line}:${f.location.column}`
			: "";
		lines.push(`${where}  ${f.severity} ${f.ruleId} ${f.message}`);
		lines.push(`    fix: ${f.fix}`);
	}
	for (const s of report.skipped) lines.push(`skipped ${s.path}: ${s.reason}`);
	const counts = SEVERITIES.map((s) => `${s} ${report.counts[s]}`).join(", ");
	lines.push(
		`${VERDICT[scanVerdict(report)]} (threshold ${report.threshold}): ${report.scanned} file${report.scanned === 1 ? "" : "s"} scanned; ${counts}; ${report.suppressed.length} suppressed by ignore comments; ${report.skipped.length} skipped.`,
	);
	return lines.join("\n");
}
