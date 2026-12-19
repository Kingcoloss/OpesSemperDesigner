import { mkdirSync, statSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import {
	basename,
	extname,
	isAbsolute,
	join,
	relative,
	resolve,
	sep,
} from "node:path";
import {
	type ChromiumOptions,
	PlaywrightChromiumLauncher,
} from "../../adapters/browser/playwright-chromium.ts";
import {
	formatVisualText,
	toVisualJson,
} from "../../adapters/reporters/visual-report.ts";
import type { BrowserLauncher } from "../../application/ports/visual-browser.ts";
import { MAX_OUTPUT_BYTES } from "../../application/use-cases/parse-model-output.ts";
import {
	type VisualReport,
	verifyVisual,
} from "../../application/use-cases/verify-visual.ts";

export const VISUAL_USAGE = `Usage:
  opessemper-visual <page.html> [--out <dir>] [--format text|json] [--browser <path>]

Sanitizes the page with DOMPurify inside headless Chrome, then takes full-page screenshots at 390, 768, 1280 and
1440 px with scripts off, a deny-by-default CSP and no network. External images, fonts and stylesheets do not load.
Screenshots are written to <dir> (default .opessemper/visual), which must be inside the current directory.
Browser: --browser, else OPESSEMPER_BROWSER, else installed Google Chrome, else Playwright's Chromium.
Exit codes: 0 every width captured and no finding, 1 a finding (FLR-11 sideways scroll),
2 visual verification incomplete (no browser, input rejected, render failed) or usage error.
A pass is not a design review: look at every screenshot before calling the design done.`;

export const DEFAULT_OUT_DIR = ".opessemper/visual";

export interface VisualCliIo {
	readonly stdout: (text: string) => void;
	readonly stderr: (text: string) => void;
	readonly cwd: string;
	readonly env: Readonly<Record<string, string | undefined>>;
}

export type LauncherFactory = (options: ChromiumOptions) => BrowserLauncher;

interface Options {
	readonly file: string;
	readonly out: string;
	readonly format: "text" | "json";
	readonly browser: string | undefined;
}

/** Composition root for visual verification. Returns the process exit code. */
export async function runVisualCli(
	argv: readonly string[],
	io: VisualCliIo,
	makeLauncher: LauncherFactory = (options) =>
		new PlaywrightChromiumLauncher(options),
): Promise<number> {
	if (argv.includes("--help") || argv.includes("-h")) {
		io.stdout(VISUAL_USAGE);
		return 0;
	}
	const options = parseOptions(argv, io.env);
	if (!options) {
		io.stderr(VISUAL_USAGE);
		return 2;
	}
	const outDir = resolve(io.cwd, options.out);
	if (!inside(io.cwd, outDir)) {
		io.stderr(
			`--out must be inside the current directory (instructions A4.21): ${options.out}`,
		);
		return 2;
	}
	const input = await readInput(resolve(io.cwd, options.file));
	const report: VisualReport =
		typeof input === "string"
			? await verifyVisual(
					{
						ok: true,
						text: input,
						model: `file:${basename(options.file)}`,
						usage: { inputTokens: 0, outputTokens: 0 },
					},
					makeLauncher(
						options.browser ? { executablePath: options.browser } : {},
					),
				)
			: { verification: "incomplete", reason: input.reason, pass: false };

	const screenshots: string[] = [];
	if (report.verification === "complete") {
		mkdirSync(outDir, { recursive: true });
		const stem = safeStem(options.file);
		for (const capture of report.captures) {
			const path = join(outDir, `${stem}-${capture.viewport.width}.png`);
			writeFileSync(path, capture.png);
			screenshots.push(relative(io.cwd, path).split(sep).join("/"));
		}
	}
	io.stdout(
		options.format === "json"
			? JSON.stringify(toVisualJson(report, screenshots), null, 2)
			: formatVisualText(report, screenshots),
	);
	if (report.verification === "incomplete") return 2;
	return report.pass ? 0 : 1;
}

function parseOptions(
	args: readonly string[],
	env: VisualCliIo["env"],
): Options | undefined {
	const files: string[] = [];
	let out = DEFAULT_OUT_DIR;
	let format: Options["format"] = "text";
	let browser = env.OPESSEMPER_BROWSER || undefined;
	for (let i = 0; i < args.length; i++) {
		const arg = args[i] as string;
		if (arg === "--out" || arg === "--format" || arg === "--browser") {
			const value = args[++i];
			if (value === undefined || value === "") return undefined;
			if (arg === "--out") out = value;
			else if (arg === "--browser") browser = value;
			else if (value === "text" || value === "json") format = value;
			else return undefined;
		} else if (arg.startsWith("-")) return undefined;
		else files.push(arg);
	}
	const [file] = files;
	if (files.length !== 1 || file === undefined) return undefined;
	return { file, out, format, browser };
}

/** The size cap is checked before reading, so a huge file is never loaded (instructions A4.22). */
async function readInput(
	path: string,
): Promise<string | { readonly reason: string }> {
	try {
		const stat = statSync(path);
		if (!stat.isFile()) return { reason: `Not a file: ${path}` };
		if (stat.size > MAX_OUTPUT_BYTES) {
			return {
				reason: `The page is larger than ${MAX_OUTPUT_BYTES} bytes, so it was not rendered.`,
			};
		}
		return await readFile(path, "utf8");
	} catch {
		return { reason: `Cannot read: ${path}` };
	}
}

function inside(root: string, target: string): boolean {
	const rel = relative(resolve(root), target);
	return (
		rel === "" ||
		(rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel))
	);
}

function safeStem(file: string): string {
	const stem = basename(file, extname(file)).replace(/[^A-Za-z0-9._-]/g, "_");
	return stem === "" || stem.startsWith(".") ? "page" : stem.slice(0, 80);
}
