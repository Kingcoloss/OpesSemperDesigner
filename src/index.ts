export {
	type ChromiumOptions,
	PlaywrightChromiumLauncher,
} from "./adapters/browser/playwright-chromium.ts";
export { DomPurifySanitizer } from "./adapters/sanitizer/dompurify-sanitizer.ts";
export type {
	ContractRead,
	DesignContractReader,
} from "./application/ports/design-contract-reader.ts";
export type {
	HtmlSanitizer,
	RemovedItem,
	SanitizedHtml,
} from "./application/ports/html-sanitizer.ts";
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
export type {
	BrowserLaunch,
	BrowserLauncher,
	Capture,
	RenderResult,
	VisualBrowser,
} from "./application/ports/visual-browser.ts";
export {
	type ContractCheck,
	checkDesignContract,
} from "./application/use-cases/check-design-contract.ts";
export {
	type CritiqueStep,
	gatherEvidence,
	openRound,
	recordReview,
} from "./application/use-cases/critique-design.ts";
export {
	MAX_OUTPUT_BYTES,
	type ParsedOutput,
	parseModelOutput,
} from "./application/use-cases/parse-model-output.ts";
export {
	type PreparedUi,
	prepareGeneratedUi,
} from "./application/use-cases/prepare-generated-ui.ts";
export {
	type ScanReport,
	type SkippedFile,
	type SourceFile,
	scanSources,
} from "./application/use-cases/scan-sources.ts";
export {
	type VisualReport,
	type VisualSource,
	verifyVisual,
	verifyVisualUrl,
} from "./application/use-cases/verify-visual.ts";
export {
	type Critique,
	type CritiqueFinding,
	type CritiqueStatus,
	critiqueStatus,
	type Evidence,
	type Review,
	type Round,
} from "./domain/critique/critique.ts";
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
	PREVIEW_CSP,
	PREVIEW_CSP_HEADER,
	previewDocument,
} from "./domain/generated-ui/preview-policy.ts";
export {
	SCANNER_RULES,
	type ScannerRule,
} from "./domain/scanner/catalogue.ts";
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
export {
	type LocalUrl,
	type LocalUrlParse,
	parseLocalUrl,
} from "./domain/visual/local-url.ts";
export {
	type LayoutMeasure,
	MAX_CAPTURE_HEIGHT,
	sidewaysScrollFindings,
	VIEWPORTS,
	type Viewport,
} from "./domain/visual/render-check.ts";
