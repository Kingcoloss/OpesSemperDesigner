import type { RuleTier } from "../finding.ts";
import type { Severity } from "../severity.ts";

/**
 * Rules the scanner implements: the `(M3)` rows of skills/anti-slop-design/references/tells.md
 * (same IDs and severities; tests/scanner/catalogue.test.ts keeps them in step) plus IGN-01.
 */
export interface ScannerRule {
	readonly id: string;
	readonly name: string;
	readonly severity: Severity;
	readonly tier: RuleTier;
	readonly title: string;
	readonly fix: string;
	readonly tags: readonly string[];
}

export const SCANNER_RULES = [
	{
		id: "FLR-02",
		name: "FocusOutlineRemoved",
		severity: "P0",
		tier: "floor",
		title: "Focus outline removed with no replacement focus style",
		fix: "Style :focus-visible with a ring of at least 3:1 contrast and an offset, or delete the outline reset.",
		tags: ["accessibility", "wcag-2.4.7"],
	},
	{
		id: "FLR-03",
		name: "ClickableNonInteractiveElement",
		severity: "P0",
		tier: "floor",
		title: "Clickable element with no role, tabindex or key handler",
		fix: "Use <button> or <a>. If it must stay custom, add an interactive role, tabindex=0 and Enter and Space handling.",
		tags: ["accessibility", "wcag-2.1.1", "wcag-4.1.2"],
	},
	{
		id: "FLR-04",
		name: "MotionWithoutReducedMotion",
		severity: "P0",
		tier: "floor",
		title: "Motion with no prefers-reduced-motion handling",
		fix: "Put non-essential motion inside @media (prefers-reduced-motion: no-preference), add a reduce override, or use motion-safe:/motion-reduce:.",
		tags: ["accessibility", "wcag-2.3.3"],
	},
	{
		id: "FLR-05",
		name: "TargetUnder24px",
		severity: "P0",
		tier: "floor",
		title: "Interactive target set below 24 x 24 CSS px",
		fix: "Make the target at least 24 x 24 px (44 px on touch), or record why the WCAG 2.5.8 spacing exception applies.",
		tags: ["accessibility", "wcag-2.5.8"],
	},
	{
		id: "CMP-03",
		name: "StreamedOutputNotLive",
		severity: "P1",
		tier: "reflex",
		title: 'Streamed output with no aria-live="polite" region',
		fix: 'Render streamed text inside aria-live="polite" (or role="log"); auto-scroll only near the bottom, else show "Jump to latest".',
		tags: ["accessibility", "ai-surface", "wcag-4.1.3"],
	},
	{
		id: "CMP-11",
		name: "InvalidBeforeInteraction",
		severity: "P2",
		tier: "finish",
		title: ":invalid styling that shows before the user interacts",
		fix: "Use :user-invalid (Tailwind user-invalid:) so errors appear after the user has interacted.",
		tags: ["forms"],
	},
	{
		id: "IGN-01",
		name: "MalformedIgnoreComment",
		severity: "P2",
		tier: "finish",
		title: "Ignore comment without a known rule id or a reason",
		fix: "Write `opessemper-ignore RULE-ID: product-specific reason`. A choice needs a recorded reason (B1.1).",
		tags: ["process"],
	},
] as const satisfies readonly ScannerRule[];

export type ScannerRuleId = (typeof SCANNER_RULES)[number]["id"];

export function scannerRule(id: ScannerRuleId): ScannerRule {
	const rule = SCANNER_RULES.find((r) => r.id === id);
	if (!rule) throw new Error(`Unknown scanner rule ${id}`);
	return rule;
}
