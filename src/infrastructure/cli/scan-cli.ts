import { isAbsolute, relative, resolve, sep } from "node:path";
import {
	blockDecision,
	parsePostToolUse,
} from "../../adapters/hooks/claude-code.ts";
import { toSarif } from "../../adapters/reporters/sarif.ts";
import { toScanJson } from "../../adapters/reporters/scan-json.ts";
import { formatScanText } from "../../adapters/reporters/scan-text.ts";
import {
	scanSources,
	scanVerdict,
} from "../../application/use-cases/scan-sources.ts";
import { sourceKind } from "../../domain/scanner/source.ts";
import {
	DEFAULT_FAIL_THRESHOLD,
	failsAt,
	SEVERITIES,
	type Severity,
} from "../../domain/severity.ts";
import { collectSources } from "../fs/source-files.ts";

export const SCAN_USAGE = `Usage:
  opessemper-scan [paths...] [--format text|json|sarif] [--threshold P0|P1|P2|P3]
  opessemper-scan hook [--threshold P0|P1|P2|P3]

Scans CSS, SCSS, HTML, Vue, Svelte, Astro, JavaScript and TypeScript files (JSX too), with the markup and CSS in their
strings, for code-certain tells (default path: .).
"hook" runs as a Claude Code PostToolUse hook: it reads the event on stdin and reports findings in the edited file.
Exit codes: 0 pass, 1 a finding at or above the threshold (default ${DEFAULT_FAIL_THRESHOLD}), 2 usage error, missing path, nothing to scan,
or INCOMPLETE: no such finding, but some UI source was not read.
Record a deliberate choice on the line above the code: opessemper-ignore RULE-ID: reason`;

export interface ScanCliIo {
	readonly stdout: (text: string) => void;
	readonly stderr: (text: string) => void;
	readonly cwd: string;
	readonly env: Readonly<Record<string, string | undefined>>;
	readonly readStdin: () => string;
}

interface Options {
	readonly paths: string[];
	readonly format: string;
	readonly threshold: Severity;
}

/** Composition root for the zero-dependency scanner. Returns the process exit code. */
export function runScanCli(argv: readonly string[], io: ScanCliIo): number {
	if (argv.includes("--help") || argv.includes("-h")) {
		io.stdout(SCAN_USAGE);
		return 0;
	}
	const hook = argv[0] === "hook";
	const options = parseOptions(hook ? argv.slice(1) : argv);
	if (
		!options ||
		(hook && (options.paths.length > 0 || options.format !== "text"))
	) {
		io.stderr(SCAN_USAGE);
		return 2;
	}
	return hook ? runHook(options.threshold, io) : runScan(options, io);
}

function parseOptions(args: readonly string[]): Options | undefined {
	const paths: string[] = [];
	let format = "text";
	let threshold: Severity = DEFAULT_FAIL_THRESHOLD;
	for (let i = 0; i < args.length; i++) {
		const arg = args[i] as string;
		if (arg === "--format" || arg === "--threshold") {
			const value = args[++i];
			if (value === undefined) return undefined;
			if (arg === "--format") {
				if (!["text", "json", "sarif"].includes(value)) return undefined;
				format = value;
			} else {
				if (!(SEVERITIES as readonly string[]).includes(value))
					return undefined;
				threshold = value as Severity;
			}
		} else if (arg.startsWith("-")) return undefined;
		else paths.push(arg);
	}
	return { paths, format, threshold };
}

function runScan(options: Options, io: ScanCliIo): number {
	const collected = collectSources(
		options.paths.length > 0 ? options.paths : ["."],
		io.cwd,
	);
	if (collected.missing.length > 0) {
		io.stderr(`Cannot read: ${collected.missing.join(", ")}`);
		return 2;
	}
	const report = scanSources(collected.files, {
		threshold: options.threshold,
		skipped: collected.skipped,
	});
	if (options.format === "json")
		io.stdout(JSON.stringify(toScanJson(report), null, 2));
	else if (options.format === "sarif")
		io.stdout(JSON.stringify(toSarif(report), null, 2));
	else io.stdout(formatScanText(report));
	if (report.scanned === 0) {
		io.stderr("No supported files were scanned; nothing was checked.");
		return 2;
	}
	const verdict = scanVerdict(report);
	if (verdict === "incomplete") {
		io.stderr(
			"Some UI source was not read (see skipped), so this is not a pass. Check those files by eye or scan other paths.",
		);
		return 2;
	}
	return verdict === "pass" ? 0 : 1;
}

/** Hook mode always exits 0 unless the input is unusable (exit 1: Claude Code shows it as a hook error). */
function runHook(threshold: Severity, io: ScanCliIo): number {
	const input = parsePostToolUse(io.readStdin());
	if (input.kind === "invalid") {
		io.stderr(`opessemper-scan hook: ${input.message}`);
		return 1;
	}
	if (input.kind === "ignored") return 0;
	const root = resolve(io.env.CLAUDE_PROJECT_DIR ?? input.event.cwd ?? io.cwd);
	const target = resolve(root, input.event.filePath);
	const rel = relative(root, target);
	if (
		rel === "" ||
		rel.startsWith("..") ||
		isAbsolute(rel) ||
		!sourceKind(target)
	)
		return 0;
	const path = rel.split(sep).join("/");
	// The whole project is read so cross-file rules (global focus style, reduced-motion reset, live region)
	// give the same answer as a CI scan; only findings in the edited file are reported.
	const collected = collectSources(["."], root);
	if (!collected.files.some((f) => f.path === path)) return 0;
	const report = scanSources(collected.files, { threshold });
	const own = report.findings.filter(
		(f) => f.location?.file === path && failsAt(f.severity, threshold),
	);
	if (own.length === 0) return 0;
	const lines = own.map(
		(f) =>
			`- ${f.location?.line}:${f.location?.column} ${f.severity} ${f.ruleId} ${f.message} Fix: ${f.fix}`,
	);
	io.stdout(
		blockDecision(
			[
				`opessemper-scan found ${own.length} issue${own.length === 1 ? "" : "s"} at or above ${threshold} in ${path}:`,
				...lines,
				"Fix them, or if the choice is deliberate, record a product-specific reason on the line above: opessemper-ignore RULE-ID: reason",
			].join("\n"),
		),
	);
	return 0;
}
