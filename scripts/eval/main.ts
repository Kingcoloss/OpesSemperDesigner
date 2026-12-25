// Measures a `claude plugin eval` result (docs/evaluation.md): copies the generated pages, runs our checks on them,
// has each page scored by a reviewer that does not know which arm made it, and writes the summary.
import { randomBytes } from "node:crypto";
import {
	chmodSync,
	existsSync,
	lstatSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	realpathSync,
	writeFileSync,
} from "node:fs";
import { dirname, extname, join, resolve, sep } from "node:path";
import critiqueSchema from "../../schemas/critique-report.v1.schema.json" with {
	type: "json",
};
import { PlaywrightChromiumLauncher } from "../../src/adapters/browser/playwright-chromium.ts";
import { GoogleDesignMdReader } from "../../src/adapters/design-contract/google-design-md.ts";
import { parseCritiqueJson } from "../../src/adapters/reporters/critique-report.ts";
import { AjvSchemaValidator } from "../../src/adapters/validation/ajv-schema-validator.ts";
import { checkDesignContract } from "../../src/application/use-cases/check-design-contract.ts";
import {
	CRITIQUE_DIR,
	runCritiqueCli,
} from "../../src/infrastructure/cli/critique-cli.ts";
import {
	type Arm,
	formatSummary,
	measurePage,
	mergeResults,
	type Page,
	type PluginEvalResult,
	type ReviewCall,
} from "./summary.ts";

const USAGE = `Usage:
  bun scripts/eval/main.ts collect <out-dir> <aggregate.json>...
  bun scripts/eval/main.ts review <out-dir> --model <id> --max-usd <n>
  bun scripts/eval/main.ts report <out-dir> --maker <id>`;

const NAME = "page";
const MAX_FILES = 50;
const MAX_FILE_BYTES = 1024 * 1024;
const REVIEW_TIMEOUT_MS = 15 * 60 * 1000;
/** One review stops here even when the total still has room. */
const MAX_REVIEW_USD = 3;
const validator = new AjvSchemaValidator();
const readJson = <T>(path: string) =>
	JSON.parse(readFileSync(path, "utf8")) as T;
const writeJson = (path: string, value: unknown) =>
	writeFileSync(path, `${JSON.stringify(value, null, "\t")}\n`);

async function critiqueCli(cwd: string, argv: readonly string[]) {
	const out: string[] = [];
	const err: string[] = [];
	const code = await runCritiqueCli(
		argv,
		{
			stdout: (t) => out.push(t),
			stderr: (t) => err.push(t),
			cwd,
			env: process.env,
		},
		(options) => new PlaywrightChromiumLauncher(options),
	);
	return { code, out: out.join("\n"), err: err.join("\n") };
}

// ---------------------------------------------------------------- collect

/** Where the run worked, from the first line of its transcript. The path must stay inside the run's own folder. */
function workspaceOf(tracePath: string): string | undefined {
	const root = dirname(dirname(tracePath));
	const first = readFileSync(tracePath, "utf8").split("\n", 1)[0] ?? "";
	const cwd = (JSON.parse(first) as { cwd?: unknown }).cwd;
	if (typeof cwd !== "string") return undefined;
	// The runner closes the modes of what the agent wrote; reopen the folders on the way for reading.
	for (const dir of [join(root, "home"), join(root, "home", "cwd")])
		if (lstatSync(dir).isDirectory()) chmodSync(dir, 0o700);
	const real = realpathSync(cwd);
	return real.startsWith(realpathSync(root) + sep) ? real : undefined;
}

/** Copies plain files only: what the agent wrote is untrusted, so links are not followed and nothing is run. */
function copySite(from: string, to: string): string[] {
	const copied: string[] = [];
	const visit = (dir: string, prefix: string) => {
		for (const entry of readdirSync(dir, { withFileTypes: true })) {
			if (entry.name.startsWith(".") || copied.length >= MAX_FILES) continue;
			const path = join(dir, entry.name);
			const name = prefix + entry.name;
			if (entry.isDirectory()) {
				chmodSync(path, 0o700);
				visit(path, `${name}/`);
			} else if (entry.isFile() && lstatSync(path).size <= MAX_FILE_BYTES) {
				chmodSync(path, 0o600);
				mkdirSync(dirname(join(to, name)), { recursive: true });
				writeFileSync(join(to, name), readFileSync(path));
				copied.push(name);
			}
		}
	};
	visit(from, "");
	return copied;
}

const TYPES: Record<string, string> = {
	".html": "text/html; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".svg": "image/svg+xml",
	".png": "image/png",
	".jpg": "image/jpeg",
};

/** Serves only the copied files on a loopback port, so pages whose UI is built by a script render too. */
function serve(site: string, files: readonly string[]) {
	return Bun.serve({
		hostname: "127.0.0.1",
		port: 0,
		fetch(request) {
			const name =
				decodeURIComponent(new URL(request.url).pathname).slice(1) ||
				"index.html";
			return files.includes(name)
				? new Response(readFileSync(join(site, name)), {
						headers: {
							"content-type": TYPES[extname(name)] ?? "text/plain",
						},
					})
				: new Response("not found", { status: 404 });
		},
	});
}

/** Only design cases are scored as pages; the others are judged by their graders. */
const isDesignCase = (name: string) =>
	/^tags: \[design\b/m.test(
		readFileSync(
			join(import.meta.dir, "../../evals", name, "prompt.md"),
			"utf8",
		),
	);

async function collect(
	out: string,
	resultFiles: readonly string[],
): Promise<void> {
	const result = mergeResults(
		resultFiles.map((file) => readJson<PluginEvalResult>(file)),
	);
	mkdirSync(out, { recursive: true });
	writeJson(join(out, "plugin-eval.json"), result);
	const pages: Page[] = [];
	for (const c of result.cases.filter((c) => isDesignCase(c.name))) {
		for (const arm of ["with", "without"] as const satisfies readonly Arm[]) {
			for (const [i, run] of (c.arms[arm] ?? []).entries()) {
				const label = `${c.name} ${arm} ${i + 1}`;
				const from =
					run.tracePath && existsSync(run.tracePath)
						? workspaceOf(run.tracePath)
						: undefined;
				if (!from) {
					console.log(`${label}: no workspace kept`);
					continue;
				}
				const id = `p${randomBytes(4).toString("hex")}`;
				const site = join(out, id, "site");
				const files = copySite(from, site);
				if (!files.includes("index.html")) {
					console.log(`${label}: no index.html`);
					continue;
				}
				const server = serve(site, files);
				const packed = await critiqueCli(join(out, id), [
					"packet",
					"--url",
					`http://127.0.0.1:${server.port}/`,
					"--source",
					"site",
					"--name",
					NAME,
				]);
				await server.stop(true);
				if (packed.code !== 0) throw new Error(`${label}: ${packed.err}`);
				pages.push({
					id,
					case: c.name,
					arm,
					run: i + 1,
					contract: contractOf(site, files),
				});
				console.log(`${label}: ${id}\n  ${packed.out.split("\n")[1]}`);
			}
		}
	}
	writeJson(join(out, "pages.json"), pages);
}

function contractOf(site: string, files: readonly string[]): Page["contract"] {
	if (!files.includes("DESIGN.md")) return "none";
	const text = readFileSync(join(site, "DESIGN.md"), "utf8");
	const reader = new GoogleDesignMdReader(validator);
	return checkDesignContract(reader, "DESIGN.md", text, "P1").pass
		? "passes"
		: "fails";
}

// ---------------------------------------------------------------- review

function claudeReview(cwd: string, model: string, budget: number): ReviewCall {
	const run = Bun.spawnSync(
		[
			"claude",
			"-p",
			`Read ${CRITIQUE_DIR}/${NAME}/round-1/packet.md and do what it says.`,
			"--model",
			model,
			// Nothing of the machine's own setup, and no tool but Read inside this folder (OWASP LLM06).
			"--safe-mode",
			"--restricted",
			"--strict-mcp-config",
			"--tools",
			"Read",
			"--no-session-persistence",
			"--output-format",
			"json",
			"--max-budget-usd",
			budget.toFixed(2),
		],
		{ cwd, stdin: "ignore", timeout: REVIEW_TIMEOUT_MS },
	);
	let reply: { is_error?: boolean; result?: string; total_cost_usd?: number };
	try {
		reply = JSON.parse(run.stdout.toString());
	} catch {
		return { model, costUsd: 0, error: "no JSON result from claude" };
	}
	const costUsd = reply.total_cost_usd ?? 0;
	if (reply.is_error || typeof reply.result !== "string")
		return {
			model,
			costUsd,
			error: String(reply.result ?? "failed").slice(0, 300),
		};
	writeFileSync(join(cwd, "review.json"), reply.result);
	return { model, costUsd };
}

async function review(out: string, model: string, maxUsd: number) {
	// Sorted by random id, so the order says nothing about the arm.
	const pages = readJson<Page[]>(join(out, "pages.json")).sort((a, b) =>
		a.id < b.id ? -1 : 1,
	);
	const file = join(out, "reviews.json");
	const calls: Record<string, ReviewCall> = existsSync(file)
		? readJson(file)
		: {};
	const spent = () => Object.values(calls).reduce((n, c) => n + c.costUsd, 0);
	for (const { id } of pages) {
		if (calls[id] && !calls[id].error) continue;
		const cwd = join(out, id);
		// A reply that does not fit the schema gets one new reviewer.
		for (let attempt = 0; attempt < 2; attempt++) {
			const left = maxUsd - spent();
			if (left <= 0) {
				console.log(`stopped: the reviews reached ${maxUsd} USD`);
				return;
			}
			const before = calls[id]?.costUsd ?? 0;
			const call = claudeReview(cwd, model, Math.min(left, MAX_REVIEW_USD));
			let error = call.error;
			if (!error) {
				const step = await critiqueCli(cwd, ["record", NAME, "review.json"]);
				if (step.code === 2) error = step.err.slice(0, 600);
			}
			calls[id] = {
				model,
				costUsd: before + call.costUsd,
				...(error ? { error } : {}),
			};
			writeJson(file, calls);
			if (!error) break;
		}
		console.log(`${id}: ${calls[id]?.error ?? "reviewed"}`);
	}
	console.log(`reviews: ${spent().toFixed(2)} USD at list price`);
}

// ---------------------------------------------------------------- report

function report(out: string, maker: string) {
	const result = readJson<PluginEvalResult>(join(out, "plugin-eval.json"));
	const pages = readJson<Page[]>(join(out, "pages.json"));
	const reviewsFile = join(out, "reviews.json");
	const calls: Record<string, ReviewCall> = existsSync(reviewsFile)
		? readJson(reviewsFile)
		: {};
	const measures = pages.map((page) => {
		const file = join(out, page.id, CRITIQUE_DIR, NAME, "critique.json");
		const critique = parseCritiqueJson(
			readFileSync(file, "utf8"),
			critiqueSchema,
			validator,
		);
		if (!critique) throw new Error(`${page.id}: damaged critique record`);
		return measurePage(page, critique);
	});
	const summary = {
		date: result.startedAt.slice(0, 10),
		claudeVersion: result.claudeVersion,
		makerModel: maker,
		reviewerModel:
			[...new Set(Object.values(calls).map((c) => c.model))].join(", ") ||
			"none",
		costUsd: {
			runs: result.costUsd,
			reviews: Object.values(calls).reduce((n, c) => n + c.costUsd, 0),
		},
		partial: result.partial ? (result.partialReason ?? "unknown") : null,
		cases: result.cases.map((c) => ({
			name: c.name,
			arms: Object.fromEntries(
				Object.entries(c.arms).map(([arm, runs]) => [
					arm,
					runs.map(
						({ score, turns, costUsd, durationSeconds, error, graders }) => ({
							score,
							turns,
							costUsd,
							durationSeconds,
							error,
							graders: graders.map(({ name, passed, scored, explanation }) => ({
								name,
								passed,
								scored,
								...(explanation ? { explanation } : {}),
							})),
						}),
					),
				]),
			),
		})),
		pages: measures,
		reviewErrors: Object.entries(calls).flatMap(([id, c]) =>
			c.error ? [{ id, error: c.error }] : [],
		),
	};
	writeJson(join(out, "results.json"), summary);
	writeFileSync(join(out, "results.md"), formatSummary(summary));
	console.log(`wrote ${join(out, "results.md")}`);
}

// ---------------------------------------------------------------- arguments

const [command, first, ...rest] = process.argv.slice(2);
const flag = (name: string) => {
	const at = rest.indexOf(name);
	return at < 0 ? undefined : rest[at + 1];
};
const model = flag("--model");
const maxUsd = Number(flag("--max-usd"));
const maker = flag("--maker");
if (command === "collect" && first && rest[0]) {
	await collect(
		resolve(first),
		rest.map((file) => resolve(file)),
	);
} else if (command === "review" && first && model && maxUsd > 0) {
	await review(resolve(first), model, maxUsd);
} else if (command === "report" && first && maker) {
	report(resolve(first), maker);
} else {
	console.error(USAGE);
	process.exitCode = 2;
}
