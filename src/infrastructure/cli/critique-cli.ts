import { randomUUID } from "node:crypto";
import {
	existsSync,
	mkdirSync,
	readFileSync,
	statSync,
	writeFileSync,
} from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import critiqueSchema from "../../../schemas/critique-report.v1.schema.json" with {
	type: "json",
};
import reviewSchema from "../../../schemas/design-review.v1.schema.json" with {
	type: "json",
};
import { PlaywrightChromiumLauncher } from "../../adapters/browser/playwright-chromium.ts";
import {
	GoogleDesignMdReader,
	LIMITS,
} from "../../adapters/design-contract/google-design-md.ts";
import {
	formatPacket,
	MAX_SOURCES,
} from "../../adapters/reporters/critique-packet.ts";
import {
	formatCritiqueText,
	parseCritiqueJson,
	toCritiqueJson,
} from "../../adapters/reporters/critique-report.ts";
import { AjvSchemaValidator } from "../../adapters/validation/ajv-schema-validator.ts";
import { checkDesignContract } from "../../application/use-cases/check-design-contract.ts";
import {
	cannotOpen,
	gatherEvidence,
	openRound,
	recordReview,
} from "../../application/use-cases/critique-design.ts";
import { MAX_OUTPUT_BYTES } from "../../application/use-cases/parse-model-output.ts";
import { scanSources } from "../../application/use-cases/scan-sources.ts";
import {
	type Critique,
	critiqueStatus,
	plainLine,
} from "../../domain/critique/critique.ts";
import { MAX_ROUNDS } from "../../domain/critique/rubric.ts";
import { DEFAULT_FAIL_THRESHOLD } from "../../domain/severity.ts";
import { parseLocalUrl } from "../../domain/visual/local-url.ts";
import { safeStem, urlStem } from "../fs/output-paths.ts";
import { collectSources, LINK_NOT_FOLLOWED } from "../fs/source-files.ts";
import {
	captureVisual,
	type LauncherFactory,
	type VisualTarget,
} from "../visual/capture.ts";

export const CRITIQUE_DIR = ".opessemper/critique";

export const CRITIQUE_USAGE = `Usage:
  opessemper-critique packet <page.html> [--source <path>]... [--design <DESIGN.md>] [--name <name>] [--browser <path>]
  opessemper-critique packet --url http://localhost:<port>/<path> --source <path>... [--design <DESIGN.md>] [--name <name>]
  opessemper-critique record <name> <review.json> [--format text|json]
  opessemper-critique report <name> [--format text|json]

packet  Runs the scanner, the screenshots and the design-contract check, then writes the packet for one reviewer who
        did not make the design. --source defaults to the page itself; --design defaults to ./DESIGN.md if it exists.
record  Validates the reviewer's JSON reply, scores the round and says what to do next. At most ${MAX_ROUNDS} rounds.
report  Shows the scores and what remains.
Files are kept in ${CRITIQUE_DIR}/<name>/ under the current directory.
Exit codes: packet 0 ready, 2 not opened; record and report 0 pass, 1 not a pass, 2 refused or usage error.`;

export interface CritiqueCliIo {
	readonly stdout: (text: string) => void;
	readonly stderr: (text: string) => void;
	readonly cwd: string;
	readonly env: Readonly<Record<string, string | undefined>>;
}

/** Same as in the record schema. A leading "-" would read as a flag, a leading "." could leave the folder. */
const NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,79}$/;
/** Room for three full rounds of bounded text; a larger record was not written by this tool. */
const MAX_RECORD_BYTES = 4 * 1024 * 1024;

const validator = new AjvSchemaValidator();

/** Composition root for the independent critique (ADR-0008). Returns the process exit code. */
export async function runCritiqueCli(
	argv: readonly string[],
	io: CritiqueCliIo,
	makeLauncher: LauncherFactory = (options) =>
		new PlaywrightChromiumLauncher(options),
): Promise<number> {
	if (argv.includes("--help") || argv.includes("-h")) {
		io.stdout(CRITIQUE_USAGE);
		return 0;
	}
	const [command, ...rest] = argv;
	const args = parseArgs(rest);
	if (args && command === "packet") {
		const target = packetTarget(args);
		if (target) return packet(target, args, io, makeLauncher);
	}
	const [name, reviewFile] = args?.positional ?? [];
	if (args && name !== undefined && NAME.test(name) && onlyFormat(args)) {
		if (command === "record" && reviewFile && args.positional.length === 2)
			return record(name, reviewFile, args.format, io);
		if (command === "report" && args.positional.length === 1)
			return report(name, args.format, io);
	}
	io.stderr(CRITIQUE_USAGE);
	return 2;
}

async function packet(
	target: VisualTarget,
	args: Args,
	io: CritiqueCliIo,
	makeLauncher: LauncherFactory,
): Promise<number> {
	const fail = (message: string) => {
		io.stderr(plainLine(message, 2000));
		return 2;
	};
	let targetId: string;
	let name = args.name;
	if (target.kind === "url") {
		const parsed = parseLocalUrl(target.value);
		if (!parsed.ok) return fail(parsed.reason);
		targetId = parsed.url.href;
		name ??= defaultName(urlStem(parsed.url.href));
	} else {
		targetId = displayPath(io.cwd, target.value);
		if (!isFile(resolve(io.cwd, target.value)))
			return fail(`Cannot read: ${target.value}`);
		name ??= defaultName(safeStem(target.value));
	}
	const previous = load(name, io.cwd);
	if (previous === "invalid") return fail(unreadable(name));
	const refused = cannotOpen(previous, targetId);
	if (refused) return fail(refused);

	const collected = collectSources(
		args.sources.length > 0 ? args.sources : [target.value],
		io.cwd,
	);
	if (collected.missing.length > 0)
		return fail(`Cannot read: ${collected.missing.join(", ")}`);
	const designFile = args.design ?? "DESIGN.md";
	let design: string | undefined;
	if (args.design !== undefined || existsSync(resolve(io.cwd, designFile))) {
		design = readCapped(resolve(io.cwd, designFile), LIMITS.maxBytes);
		if (design === undefined)
			return fail(
				`Cannot read ${designFile}, or it is larger than ${LIMITS.maxBytes} bytes.`,
			);
	}

	const round = (previous?.rounds.length ?? 0) + 1;
	const roundDir = join(critiqueDir(name, io.cwd), `round-${round}`);
	const visual = await captureVisual(
		target,
		{ cwd: io.cwd, outDir: roundDir, browser: args.browser ?? browser(io) },
		makeLauncher,
	);
	const evidence = gatherEvidence(
		scanSources(collected.files, {
			threshold: DEFAULT_FAIL_THRESHOLD,
			skipped: collected.skipped,
		}),
		visual.report,
		design === undefined
			? undefined
			: checkDesignContract(
					new GoogleDesignMdReader(validator),
					displayPath(io.cwd, designFile),
					design,
					DEFAULT_FAIL_THRESHOLD,
				),
	);
	// The reviewer reads what the scanner could not, or a page whose UI sits in such a file can never be scored.
	const named = new Set(args.sources.map((s) => displayPath(io.cwd, s)));
	const readable = [
		...collected.files,
		...collected.skipped.filter((s) => s.reason !== LINK_NOT_FOLLOWED),
	].map((f) => f.path);
	const sources = [
		...readable.filter((path) => named.has(path)),
		...readable.filter((path) => !named.has(path)),
	];
	const packetId = randomUUID();
	const step = openRound(previous, {
		name,
		target: targetId,
		packetId,
		evidence,
	});
	if (!step.ok) return fail(step.problems.join(" "));

	mkdirSync(roundDir, { recursive: true });
	const packetFile = join(roundDir, "packet.md");
	writeFileSync(
		packetFile,
		formatPacket({
			packetId,
			target: targetId,
			evidence,
			screenshots: visual.screenshots,
			sources,
			...(design === undefined ? {} : { contract: design }),
		}),
	);
	save(step.critique, io.cwd);
	const shown = displayPath(io.cwd, packetFile);
	io.stdout(
		[
			`packet for round ${round} of ${MAX_ROUNDS}: ${shown}`,
			`tool findings: ${evidence.findings.length}`,
			...evidence.gaps.map((g) => `blocks a pass: ${g}`),
			...(sources.length > MAX_SOURCES
				? [
						`${sources.length - MAX_SOURCES} source files are not listed for the reviewer. If they hold UI, pass a narrower --source.`,
					]
				: []),
			"Give only this file to a reviewer with a fresh context (a new subagent or session), with no notes of your own.",
			`Save the JSON reply, then run: opessemper-critique record ${name} <review.json>`,
		].join("\n"),
	);
	return 0;
}

function record(
	name: string,
	reviewFile: string,
	format: Format,
	io: CritiqueCliIo,
): number {
	const critique = load(name, io.cwd);
	if (critique === undefined || critique === "invalid") {
		io.stderr(critique ? unreadable(name) : noCritique(name));
		return 2;
	}
	const text = readCapped(resolve(io.cwd, reviewFile), MAX_OUTPUT_BYTES);
	if (text === undefined) {
		io.stderr(
			plainLine(
				`Cannot read ${reviewFile}, or it is larger than ${MAX_OUTPUT_BYTES} bytes.`,
				2000,
			),
		);
		return 2;
	}
	const step = recordReview(
		critique,
		{
			ok: true,
			text,
			model: "host-reviewer",
			usage: { inputTokens: 0, outputTokens: 0 },
		},
		reviewSchema,
		validator,
	);
	if (!step.ok) {
		io.stderr(
			[
				"Review refused; nothing was recorded and no round was used.",
				...step.problems.map((p) => `  ${plainLine(p, 600)}`),
			].join("\n"),
		);
		return 2;
	}
	save(step.critique, io.cwd);
	return print(step.critique, format, io);
}

function report(name: string, format: Format, io: CritiqueCliIo): number {
	const critique = load(name, io.cwd);
	if (critique === undefined || critique === "invalid") {
		io.stderr(critique ? unreadable(name) : noCritique(name));
		return 2;
	}
	return print(critique, format, io);
}

function print(critique: Critique, format: Format, io: CritiqueCliIo): number {
	io.stdout(
		format === "json"
			? JSON.stringify(toCritiqueJson(critique), null, 2)
			: formatCritiqueText(critique),
	);
	return critiqueStatus(critique) === "passed" ? 0 : 1;
}

// ---------------------------------------------------------------- arguments

type Format = "text" | "json";

interface Args {
	readonly positional: readonly string[];
	readonly sources: readonly string[];
	readonly url?: string;
	readonly design?: string;
	readonly name?: string;
	readonly browser?: string;
	readonly format: Format;
	/** Flags seen, so a flag of another command is a usage error instead of being ignored. */
	readonly flags: ReadonlySet<string>;
}

const SINGLE = ["--url", "--design", "--name", "--browser", "--format"];

function parseArgs(args: readonly string[]): Args | undefined {
	const positional: string[] = [];
	const sources: string[] = [];
	const values = new Map<string, string>();
	for (let i = 0; i < args.length; i++) {
		const arg = args[i] as string;
		if (!arg.startsWith("-")) {
			positional.push(arg);
			continue;
		}
		const value = args[++i];
		if (!value) return undefined;
		if (arg === "--source") sources.push(value);
		else if (SINGLE.includes(arg) && !values.has(arg)) values.set(arg, value);
		else return undefined;
	}
	const format = values.get("--format") ?? "text";
	if (format !== "text" && format !== "json") return undefined;
	const name = values.get("--name");
	if (name !== undefined && !NAME.test(name)) return undefined;
	const url = values.get("--url");
	const design = values.get("--design");
	const browserPath = values.get("--browser");
	return {
		positional,
		sources,
		format,
		flags: new Set([
			...values.keys(),
			...(sources.length > 0 ? ["--source"] : []),
		]),
		...(url === undefined ? {} : { url }),
		...(design === undefined ? {} : { design }),
		...(name === undefined ? {} : { name }),
		...(browserPath === undefined ? {} : { browser: browserPath }),
	};
}

/** One page file, or --url with at least one --source; undefined is a usage error. */
function packetTarget(args: Args): VisualTarget | undefined {
	if (args.flags.has("--format")) return undefined;
	const [file, ...extra] = args.positional;
	if (args.url !== undefined) {
		return file === undefined && args.sources.length > 0
			? { kind: "url", value: args.url }
			: undefined;
	}
	return file !== undefined && extra.length === 0
		? { kind: "file", value: file }
		: undefined;
}

function onlyFormat(args: Args): boolean {
	return [...args.flags].every((flag) => flag === "--format");
}

// ---------------------------------------------------------------- files

function critiqueDir(name: string, cwd: string): string {
	return join(resolve(cwd), CRITIQUE_DIR, name);
}

function load(name: string, cwd: string): Critique | "invalid" | undefined {
	const path = join(critiqueDir(name, cwd), "critique.json");
	if (!existsSync(path)) return undefined;
	const text = readCapped(path, MAX_RECORD_BYTES);
	if (text === undefined) return "invalid";
	const critique = parseCritiqueJson(text, critiqueSchema, validator);
	return critique?.name === name ? critique : "invalid";
}

function save(critique: Critique, cwd: string): void {
	const dir = critiqueDir(critique.name, cwd);
	mkdirSync(dir, { recursive: true });
	writeFileSync(
		join(dir, "critique.json"),
		`${JSON.stringify(toCritiqueJson(critique), null, 2)}\n`,
	);
}

function readCapped(path: string, maxBytes: number): string | undefined {
	try {
		const stat = statSync(path);
		if (!stat.isFile() || stat.size > maxBytes) return undefined;
		return readFileSync(path, "utf8");
	} catch {
		return undefined;
	}
}

function isFile(path: string): boolean {
	try {
		return statSync(path).isFile();
	} catch {
		return false;
	}
}

function defaultName(stem: string): string {
	return NAME.test(stem) ? stem : `page_${stem}`.slice(0, 80);
}

function displayPath(cwd: string, path: string): string {
	return relative(resolve(cwd), resolve(cwd, path)).split(sep).join("/");
}

function browser(io: CritiqueCliIo): string | undefined {
	return io.env.OPESSEMPER_BROWSER || undefined;
}

function unreadable(name: string): string {
	return `${CRITIQUE_DIR}/${name}/critique.json is not a record this version can read. Nothing was changed; use another --name or ask the user what to do with it.`;
}

function noCritique(name: string): string {
	return `No critique named "${name}" in ${CRITIQUE_DIR}. Run opessemper-critique packet first.`;
}
