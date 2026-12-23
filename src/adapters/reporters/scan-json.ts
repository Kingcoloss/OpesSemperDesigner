import type { ScanReport } from "../../application/use-cases/scan-sources.ts";
import type { Finding } from "../../domain/finding.ts";
import { SCANNER_TOOL } from "./tool.ts";

/** JSON report; shape fixed by schemas/scan-report.v1.schema.json. */
export function toScanJson(report: ScanReport): unknown {
	return {
		schemaVersion: 1,
		tool: { name: SCANNER_TOOL.name, version: SCANNER_TOOL.version },
		threshold: report.threshold,
		pass: report.pass,
		complete: report.complete,
		scanned: report.scanned,
		counts: report.counts,
		findings: report.findings.map(flat),
		suppressed: report.suppressed.map((s) => ({
			...flat(s.finding),
			reason: s.reason,
		})),
		skipped: report.skipped.map(({ path, reason }) => ({ path, reason })),
	};
}

function flat(f: Finding) {
	return {
		ruleId: f.ruleId,
		severity: f.severity,
		tier: f.tier,
		message: f.message,
		fix: f.fix,
		file: f.location?.file ?? "",
		line: f.location?.line ?? 1,
		column: f.location?.column ?? 1,
	};
}
