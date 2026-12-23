import { lstatSync, readdirSync, readFileSync, type Stats } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import type {
	SkippedFile,
	SourceFile,
} from "../../application/use-cases/scan-sources.ts";
import { isUnreadUi, sourceKind } from "../../domain/scanner/source.ts";

/** Resource caps for one scan (instructions A4.22). Anything over a cap is listed as skipped. */
export const SCAN_LIMITS = {
	maxFileBytes: 1024 * 1024,
	maxFiles: 10_000,
	maxTotalBytes: 64 * 1024 * 1024,
} as const;

/** Reason for a link; the target can be outside the project, so callers must not offer it to a reader either. */
export const LINK_NOT_FOLLOWED = "symbolic link not followed";

/** Build output and dependencies; every directory whose name starts with "." is skipped too. */
const SKIPPED_DIRECTORIES = new Set([
	"node_modules",
	"dist",
	"build",
	"out",
	"coverage",
	"vendor",
]);

export interface Collected {
	readonly files: SourceFile[];
	readonly skipped: SkippedFile[];
	/** Inputs that do not exist. */
	readonly missing: string[];
}

/**
 * Reads the supported files under `inputs` (files or directories). Symbolic links are not followed, so a
 * scan never leaves the trees it was given. Paths in the result are relative to `root`, with `/`.
 */
export function collectSources(
	inputs: readonly string[],
	root: string,
): Collected {
	const out: Collected = { files: [], skipped: [], missing: [] };
	const seen = new Set<string>();
	let totalBytes = 0;
	const display = (abs: string) =>
		relative(root, abs).split(sep).join("/") || ".";

	const visitFile = (abs: string, stat: Stats, explicit: boolean) => {
		if (seen.has(abs)) return;
		seen.add(abs);
		const path = display(abs);
		if (!sourceKind(abs)) {
			if (explicit || isUnreadUi(abs))
				out.skipped.push({ path, reason: "unsupported file type" });
			return;
		}
		if (/\.min\.[a-z]+$/i.test(abs)) {
			out.skipped.push({
				path,
				reason: "minified file",
				generated: !explicit,
			});
			return;
		}
		if (stat.size > SCAN_LIMITS.maxFileBytes) {
			out.skipped.push({ path, reason: "larger than 1 MiB" });
			return;
		}
		if (out.files.length >= SCAN_LIMITS.maxFiles) {
			out.skipped.push({
				path,
				reason: `file limit (${SCAN_LIMITS.maxFiles}) reached`,
			});
			return;
		}
		if (totalBytes + stat.size > SCAN_LIMITS.maxTotalBytes) {
			out.skipped.push({ path, reason: "total size limit (64 MiB) reached" });
			return;
		}
		totalBytes += stat.size;
		out.files.push({ path, text: readFileSync(abs, "utf8") });
	};

	for (const input of inputs) {
		const start = resolve(root, input);
		let stat: Stats;
		try {
			stat = lstatSync(start);
		} catch {
			out.missing.push(input);
			continue;
		}
		if (stat.isSymbolicLink()) {
			out.skipped.push({
				path: display(start),
				reason: LINK_NOT_FOLLOWED,
			});
			continue;
		}
		if (stat.isFile()) {
			visitFile(start, stat, true);
			continue;
		}
		const stack = [start];
		while (stack.length > 0) {
			const dir = stack.pop() as string;
			const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
				a.name < b.name ? 1 : a.name > b.name ? -1 : 0,
			);
			for (const entry of entries) {
				const abs = join(dir, entry.name);
				if (entry.isDirectory()) {
					if (
						!entry.name.startsWith(".") &&
						!SKIPPED_DIRECTORIES.has(entry.name)
					) {
						stack.push(abs);
					}
				} else if (entry.isFile()) {
					visitFile(abs, lstatSync(abs), false);
				}
			}
		}
	}
	out.files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
	return out;
}
