import type { ScanReport } from "../../application/use-cases/scan-sources.ts";
import type { Finding } from "../../domain/finding.ts";
import { SCANNER_RULES } from "../../domain/scanner/catalogue.ts";
import type { Severity } from "../../domain/severity.ts";
import { SCANNER_TOOL } from "./tool.ts";

/**
 * SARIF 2.1.0 log for GitHub code scanning and other viewers. Validated in tests against the OASIS schema
 * (tests/fixtures/sarif/). Paths are relative to `%SRCROOT%`, so no local absolute path leaves the machine.
 */
export const SARIF_SCHEMA_URI =
	"https://docs.oasis-open.org/sarif/sarif/v2.1.0/errata01/os/schemas/sarif-schema-2.1.0.json";

const LEVEL: Record<Severity, "error" | "warning" | "note"> = {
	P0: "error",
	P1: "error",
	P2: "warning",
	P3: "note",
};
const PROBLEM_SEVERITY: Record<
	Severity,
	"error" | "warning" | "recommendation"
> = {
	P0: "error",
	P1: "error",
	P2: "warning",
	P3: "recommendation",
};

export function toSarif(report: ScanReport): unknown {
	const rules = SCANNER_RULES.map((r) => ({
		id: r.id,
		name: r.name,
		shortDescription: { text: r.title },
		fullDescription: {
			text: `${r.title}. Severity ${r.severity}, ${r.tier} tier. A finding shows an unchosen default or a floor violation, not AI authorship.`,
		},
		help: { text: r.fix },
		helpUri: SCANNER_TOOL.rulesUri,
		defaultConfiguration: { level: LEVEL[r.severity] },
		properties: {
			tags: [...r.tags],
			precision: "high",
			"problem.severity": PROBLEM_SEVERITY[r.severity],
		},
	}));
	const index = new Map<string, number>(rules.map((r, i) => [r.id, i]));
	const result = (f: Finding, justification?: string) => ({
		ruleId: f.ruleId,
		ruleIndex: index.get(f.ruleId) ?? -1,
		level: LEVEL[f.severity],
		message: { text: f.message },
		locations: [
			{
				physicalLocation: {
					artifactLocation: {
						uri: toUri(f.location?.file ?? ""),
						uriBaseId: "%SRCROOT%",
					},
					region: {
						startLine: f.location?.line ?? 1,
						startColumn: f.location?.column ?? 1,
					},
				},
			},
		],
		properties: { severity: f.severity, tier: f.tier, fix: f.fix },
		...(justification === undefined
			? {}
			: { suppressions: [{ kind: "inSource", justification }] }),
	});
	return {
		$schema: SARIF_SCHEMA_URI,
		version: "2.1.0",
		runs: [
			{
				tool: {
					driver: {
						name: SCANNER_TOOL.name,
						version: SCANNER_TOOL.version,
						semanticVersion: SCANNER_TOOL.version,
						informationUri: SCANNER_TOOL.informationUri,
						rules,
					},
				},
				invocations: [
					{
						executionSuccessful: true,
						toolExecutionNotifications: report.skipped.map((s) => ({
							level: s.generated ? "note" : "warning",
							message: { text: `Not fully scanned: ${s.path}: ${s.reason}` },
						})),
					},
				],
				columnKind: "utf16CodeUnits",
				results: [
					...report.findings.map((f) => result(f)),
					...report.suppressed.map((s) => result(s.finding, s.reason)),
				],
			},
		],
	};
}

function toUri(path: string): string {
	return path.split("/").map(encodeURIComponent).join("/");
}
