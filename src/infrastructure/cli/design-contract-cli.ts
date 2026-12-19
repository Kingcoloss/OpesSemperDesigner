import { readFileSync, statSync } from "node:fs";
import { toDtcg } from "../../adapters/design-contract/dtcg.ts";
import {
	GoogleDesignMdReader,
	LIMITS,
	PINNED_SPEC,
} from "../../adapters/design-contract/google-design-md.ts";
import { AjvSchemaValidator } from "../../adapters/validation/ajv-schema-validator.ts";
import {
	type ContractCheck,
	checkDesignContract,
} from "../../application/use-cases/check-design-contract.ts";
import {
	DEFAULT_FAIL_THRESHOLD,
	SEVERITIES,
	type Severity,
} from "../../domain/severity.ts";

export const USAGE = `Usage:
  opessemper-design check <DESIGN.md> [--threshold P0|P1|P2|P3] [--format text|json]
  opessemper-design export <DESIGN.md> --format dtcg

check   Validates the design contract; exit 1 on a contract error or a finding at or above the threshold (default ${DEFAULT_FAIL_THRESHOLD}).
export  Writes W3C Design Tokens (DTCG 2025.10) JSON to stdout.
Exit codes: 0 pass, 1 contract errors or failing findings, 2 usage or file error.`;

export interface CliIo {
	readonly stdout: (text: string) => void;
	readonly stderr: (text: string) => void;
	readonly readFile?: (path: string) => string;
}

/** Composition root for the design-contract commands. Returns the process exit code. */
export function runDesignContractCli(
	argv: readonly string[],
	io: CliIo,
): number {
	const [command, file, ...rest] = argv;
	const options = parseOptions(rest);
	if ((command !== "check" && command !== "export") || !file || !options) {
		io.stderr(USAGE);
		return 2;
	}
	const threshold = (options.threshold ?? DEFAULT_FAIL_THRESHOLD) as Severity;
	const format = options.format ?? (command === "check" ? "text" : "dtcg");
	const validFormat =
		command === "check" ? ["text", "json"].includes(format) : format === "dtcg";
	if (!SEVERITIES.includes(threshold) || !validFormat) {
		io.stderr(USAGE);
		return 2;
	}

	let text: string;
	try {
		text = io.readFile ? io.readFile(file) : readLimited(file);
	} catch (error) {
		io.stderr(
			`Cannot read ${file}: ${error instanceof Error ? error.message : String(error)}`,
		);
		return 2;
	}

	const check = checkDesignContract(
		new GoogleDesignMdReader(new AjvSchemaValidator()),
		file,
		text,
		threshold,
	);
	if (command === "export") {
		if (!check.contract) {
			io.stderr(formatText(check));
			return 1;
		}
		const exported = toDtcg(check.contract);
		for (const warning of exported.warnings) io.stderr(`warning: ${warning}`);
		io.stdout(JSON.stringify(exported.tokens, null, 2));
		return 0;
	}
	io.stdout(
		format === "json"
			? JSON.stringify(
					{ ...withoutContract(check), spec: PINNED_SPEC },
					null,
					2,
				)
			: formatText(check),
	);
	return check.pass ? 0 : 1;
}

function parseOptions(
	args: readonly string[],
): Record<string, string> | undefined {
	const options: Record<string, string> = {};
	for (let i = 0; i < args.length; i += 2) {
		const key = args[i];
		const value = args[i + 1];
		if ((key !== "--threshold" && key !== "--format") || value === undefined)
			return undefined;
		options[key.slice(2)] = value;
	}
	return options;
}

function readLimited(file: string): string {
	if (statSync(file).size > LIMITS.maxBytes) {
		throw new Error(`file is larger than ${LIMITS.maxBytes} bytes`);
	}
	return readFileSync(file, "utf8");
}

function withoutContract(
	check: ContractCheck,
): Omit<ContractCheck, "contract"> {
	const { contract: _contract, ...rest } = check;
	return rest;
}

export function formatText(check: ContractCheck): string {
	const lines = [
		`${check.file}: ${check.pass ? "PASS" : "FAIL"} (threshold ${check.threshold})`,
	];
	for (const error of check.errors) {
		lines.push(
			`  error ${error.line ? `line ${error.line}: ` : ""}${error.message}`,
		);
	}
	for (const finding of check.findings) {
		const where = finding.location ? `line ${finding.location.line}: ` : "";
		lines.push(
			`  ${finding.severity} ${finding.ruleId} [${finding.tier}] ${where}${finding.message}`,
		);
		lines.push(`     fix: ${finding.fix}`);
	}
	const counts = SEVERITIES.map(
		(s) => `${s}: ${check.findings.filter((f) => f.severity === s).length}`,
	);
	lines.push(
		`${check.errors.length} contract errors; findings ${counts.join(", ")}`,
	);
	return lines.join("\n");
}
