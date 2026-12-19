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
}

export interface ScanReport {
	/** False when a finding is at or above the threshold. Zero scanned files is not a pass. */
	readonly pass: boolean;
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
		if (source.truncated) {
			skipped.push({
				path: file.path,
				reason: "nested deeper than 256 levels; the deeper part was not read",
			});
		}
		parsed.push(source);
	}
	const { findings, suppressed } = evaluateSources(parsed);
	const counts = Object.fromEntries(
		SEVERITIES.map((s) => [s, findings.filter((f) => f.severity === s).length]),
	) as Record<Severity, number>;
	return {
		pass:
			parsed.length > 0 &&
			!findings.some((f) => failsAt(f.severity, options.threshold)),
		threshold: options.threshold,
		scanned: parsed.length,
		findings,
		suppressed,
		skipped,
		counts,
	};
}
