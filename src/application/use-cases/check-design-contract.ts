import type {
	ContractError,
	DesignContract,
} from "../../domain/design-contract/model.ts";
import { evaluateContract } from "../../domain/design-contract/rules.ts";
import type { Finding } from "../../domain/finding.ts";
import {
	compareSeverity,
	failsAt,
	type Severity,
} from "../../domain/severity.ts";
import type { DesignContractReader } from "../ports/design-contract-reader.ts";

export interface ContractCheck {
	readonly file: string;
	/** False when the contract could not be read or a finding fails the threshold. */
	readonly pass: boolean;
	readonly threshold: Severity;
	readonly errors: readonly ContractError[];
	readonly findings: readonly Finding[];
	readonly contract?: DesignContract;
}

/** Read a design contract and run every rule. Unreadable contracts fail at any threshold. */
export function checkDesignContract(
	reader: DesignContractReader,
	file: string,
	text: string,
	threshold: Severity,
): ContractCheck {
	const read = reader.read(text);
	if (!read.ok) {
		return { file, pass: false, threshold, errors: read.errors, findings: [] };
	}
	const findings = evaluateContract(read.contract, file).sort((a, b) =>
		compareSeverity(a.severity, b.severity),
	);
	return {
		file,
		pass: !findings.some((f) => failsAt(f.severity, threshold)),
		threshold,
		errors: [],
		findings,
		contract: read.contract,
	};
}
