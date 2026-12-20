import type { RemovedItem } from "../../application/ports/html-sanitizer.ts";
import type { VisualReport } from "../../application/use-cases/verify-visual.ts";
import { VISUAL_TOOL } from "./tool.ts";

/** JSON report; shape fixed by schemas/visual-report.v1.schema.json. `screenshots` are paths, one per capture. */
export function toVisualJson(
	report: VisualReport,
	screenshots: readonly string[],
): unknown {
	const tool = { name: VISUAL_TOOL.name, version: VISUAL_TOOL.version };
	if (report.verification === "incomplete") {
		return {
			schemaVersion: 1,
			tool,
			verification: "incomplete",
			pass: false,
			reason: report.reason,
		};
	}
	return {
		schemaVersion: 1,
		tool,
		verification: "complete",
		pass: report.pass,
		browser: report.browser,
		...(report.mode === "html"
			? { mode: "html", sanitizer: report.sanitizer }
			: { mode: "url", url: report.url }),
		captures: report.captures.map((c, i) => ({
			width: c.viewport.width,
			height: c.viewport.height,
			contentWidth: c.contentWidth,
			contentHeight: c.contentHeight,
			clipped: c.clipped,
			screenshot: screenshots[i] ?? "",
		})),
		findings: report.findings.map((f) => ({
			ruleId: f.ruleId,
			severity: f.severity,
			tier: f.tier,
			message: f.message,
			fix: f.fix,
		})),
		...(report.mode === "html"
			? { removed: distinctRemoved(report.removed).slice(0, MAX_REMOVED) }
			: {}),
		blocked: report.blocked,
	};
}

const MAX_REMOVED = 100;

function distinctRemoved(removed: readonly RemovedItem[]): RemovedItem[] {
	const seen = new Map<string, RemovedItem>();
	for (const r of removed)
		seen.set(`${r.kind}:${r.element ?? ""}:${r.name}`, r);
	return [...seen.values()];
}

/** Human-readable report. It always ends with a reminder that a pass is not a design review. */
export function formatVisualText(
	report: VisualReport,
	screenshots: readonly string[],
): string {
	if (report.verification === "incomplete") {
		return `VISUAL VERIFICATION INCOMPLETE: ${report.reason}\nNo screenshot was checked; do not report this design as visually verified.`;
	}
	const lines = report.captures.map(
		(c, i) =>
			`${c.viewport.width}x${c.viewport.height}  page ${c.contentWidth}x${c.contentHeight}${c.clipped ? " (cut at the capture limit)" : ""}  ${screenshots[i] ?? ""}`,
	);
	for (const f of report.findings) {
		lines.push(`${f.severity} ${f.ruleId} ${f.message}`, `    fix: ${f.fix}`);
	}
	if (report.mode === "url") {
		lines.push(
			`rendered ${report.url} with scripts on; only its own origin could load`,
		);
	} else if (report.removed.length > 0) {
		const names = [
			...new Set(
				report.removed.map((r) =>
					r.kind === "attribute" ? `${r.element}[${r.name}]` : `<${r.name}>`,
				),
			),
		];
		lines.push(`sanitizer removed: ${names.join(", ")}`);
	}
	for (const note of report.blocked)
		lines.push(`not loaded in preview: ${note}`);
	lines.push(
		`${report.pass ? "PASS" : "FAIL"}: ${report.captures.length} screenshots (${report.browser}${report.mode === "html" ? `, ${report.sanitizer}` : ", dev server"}); ${report.findings.length} finding${report.findings.length === 1 ? "" : "s"}. Look at every screenshot before calling the design done.`,
	);
	return lines.join("\n");
}
