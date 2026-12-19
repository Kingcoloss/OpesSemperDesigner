import type { Severity } from "./severity.ts";

/** Rule tier from the instructions (B2): Floor = MUST, Reflex = DEFAULT, Finish = CONTEXT. */
export type RuleTier = "floor" | "reflex" | "finish";

export interface SourceLocation {
	readonly file: string;
	readonly line: number;
	readonly column: number;
}

/** A detected unchosen default or floor violation. It never asserts AI authorship. */
export interface Finding {
	readonly ruleId: string;
	readonly tier: RuleTier;
	readonly severity: Severity;
	readonly message: string;
	readonly fix: string;
	readonly location?: SourceLocation;
}
