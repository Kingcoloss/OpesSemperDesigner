import { mkdirSync, statSync, writeFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { basename, join, relative, resolve, sep } from "node:path";
import type { ChromiumOptions } from "../../adapters/browser/playwright-chromium.ts";
import type { BrowserLauncher } from "../../application/ports/visual-browser.ts";
import { MAX_OUTPUT_BYTES } from "../../application/use-cases/parse-model-output.ts";
import {
	type VisualReport,
	verifyVisual,
	verifyVisualUrl,
} from "../../application/use-cases/verify-visual.ts";
import { parseLocalUrl } from "../../domain/visual/local-url.ts";
import { safeStem, urlStem } from "../fs/output-paths.ts";

export type LauncherFactory = (options: ChromiumOptions) => BrowserLauncher;

/** A generated HTML file, or the URL of a running dev server. */
export interface VisualTarget {
	readonly kind: "file" | "url";
	readonly value: string;
}

/** Runs the visual check on a target and writes one PNG per width to `outDir` when it completed. */
export async function captureVisual(
	target: VisualTarget,
	options: {
		readonly cwd: string;
		readonly outDir: string;
		readonly browser: string | undefined;
	},
	makeLauncher: LauncherFactory,
): Promise<{
	readonly report: VisualReport;
	/** Relative to `cwd`, with `/`, one per capture. */
	readonly screenshots: readonly string[];
}> {
	const { cwd, outDir } = options;
	const launcherOptions = options.browser
		? { executablePath: options.browser }
		: {};
	let report: VisualReport;
	let stem: string;
	if (target.kind === "url") {
		const parsed = parseLocalUrl(target.value);
		stem = parsed.ok ? urlStem(parsed.url.href) : "page";
		report = parsed.ok
			? await verifyVisualUrl(
					parsed.url,
					makeLauncher({
						...launcherOptions,
						allowOrigin: parsed.url.origin,
					}),
				)
			: { verification: "incomplete", reason: parsed.reason, pass: false };
	} else {
		stem = safeStem(target.value);
		const input = await readInput(resolve(cwd, target.value));
		report =
			typeof input === "string"
				? await verifyVisual(
						{
							ok: true,
							text: input,
							model: `file:${basename(target.value)}`,
							usage: { inputTokens: 0, outputTokens: 0 },
						},
						makeLauncher(launcherOptions),
					)
				: { verification: "incomplete", reason: input.reason, pass: false };
	}

	const screenshots: string[] = [];
	if (report.verification === "complete") {
		mkdirSync(outDir, { recursive: true });
		for (const capture of report.captures) {
			const path = join(outDir, `${stem}-${capture.viewport.width}.png`);
			writeFileSync(path, capture.png);
			screenshots.push(relative(cwd, path).split(sep).join("/"));
		}
	}
	return { report, screenshots };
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
