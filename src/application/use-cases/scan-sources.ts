import type { Finding } from "../../domain/finding.ts";
import { type ParsedSource, parseSource } from "../../domain/scanner/parse.ts";
import {
	evaluateSources,
	type Suppressed,
} from "../../domain/scanner/rules.ts";
import { failsAt, SEVERITIES, type Severity } from "../../domain/severity.ts";

export interface SourceFile {
	/** Path as reported: relative to the scan root, with `/` separators. */
	readonly path: string;
	readonly text: string;
}

export interface SkippedFile {
	readonly path: string;
	readonly reason: string;
	/** Build output, not source: listed, but the scan is still complete without it. */
	readonly generated?: boolean;
}

export interface ScanReport {
	/** True only for a complete scan with no finding at or above the threshold. */
	readonly pass: boolean;
	/** False when nothing was scanned, or source that holds UI was not read or read only in part. */
	readonly complete: boolean;
	readonly threshold: Severity;
	readonly scanned: number;
	readonly findings: readonly Finding[];
	readonly suppressed: readonly Suppressed[];
	/** Files not read, or read only in part; listed so a clean result is never overstated. */
	readonly skipped: readonly SkippedFile[];
	readonly counts: Readonly<Record<Severity, number>>;
}

/** Scans source files for code-certain tells (ADR-0004). Pure: the caller reads the files. */
export function scanSources(
	files: readonly SourceFile[],
	options: {
		readonly threshold: Severity;
		readonly skipped?: readonly SkippedFile[];
	},
): ScanReport {
	const skipped = [...(options.skipped ?? [])];
	const parsed: ParsedSource[] = [];
	for (const file of files) {
		const source = parseSource(file.path, file.text);
		if (!source) {
			skipped.push({ path: file.path, reason: "unsupported file type" });
			continue;
		}
		if (source.unread) skipped.push({ path: file.path, reason: source.unread });
		parsed.push(source);
	}
	const { findings, suppressed } = evaluateSources(parsed);
	const counts = Object.fromEntries(
		SEVERITIES.map((s) => [s, findings.filter((f) => f.severity === s).length]),
	) as Record<Severity, number>;
	const complete = parsed.length > 0 && skipped.every((s) => s.generated);
	return {
		pass:
			complete && !findings.some((f) => failsAt(f.severity, options.threshold)),
		complete,
		threshold: options.threshold,
		scanned: parsed.length,
		findings,
		suppressed,
		skipped,
		counts,
	};
}

/** One word for a report. A finding outranks an incomplete scan: it is certain, and it needs a fix either way. */
export function scanVerdict(
	report: ScanReport,
): "pass" | "fail" | "incomplete" | "nothing" {
	if (report.scanned === 0) return "nothing";
	if (report.findings.some((f) => failsAt(f.severity, report.threshold)))
		return "fail";
	return report.complete ? "pass" : "incomplete";
}
