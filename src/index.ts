export type {
	ContractRead,
	DesignContractReader,
} from "./application/ports/design-contract-reader.ts";
export type {
	ModelError,
	ModelErrorKind,
	ModelMessage,
	ModelProvider,
	ModelRequest,
	ModelResult,
	ModelUsage,
} from "./application/ports/model-provider.ts";
export type {
	JsonSchema,
	SchemaIssue,
	SchemaValidation,
	SchemaValidator,
} from "./application/ports/schema-validator.ts";
export {
	type ContractCheck,
	checkDesignContract,
} from "./application/use-cases/check-design-contract.ts";
export {
	MAX_OUTPUT_BYTES,
	type ParsedOutput,
	parseModelOutput,
} from "./application/use-cases/parse-model-output.ts";
export {
	type ColorParse,
	type ContrastResult,
	contrastRatio,
	parseColor,
	relativeLuminance,
	toHex,
} from "./domain/design-contract/color.ts";
export type {
	Color,
	Component,
	ContractError,
	Decision,
	DesignContract,
	Dimension,
	Motion,
	Section,
	Token,
	Typography,
} from "./domain/design-contract/model.ts";
export {
	evaluateContract,
	MIN_CONTRAST_LARGE_TEXT,
	MIN_CONTRAST_TEXT,
} from "./domain/design-contract/rules.ts";
export type { Finding, RuleTier, SourceLocation } from "./domain/finding.ts";
export {
	compareSeverity,
	DEFAULT_FAIL_THRESHOLD,
	escalate,
	failsAt,
	type RiskRating,
	SEVERITIES,
	type Severity,
	severityFromRisk,
} from "./domain/severity.ts";
