import type { Finding } from "../finding.ts";

export interface Viewport {
	readonly width: number;
	readonly height: number;
}

/** The four widths every design is checked at (instructions B5.4), each with a common screen height. */
export const VIEWPORTS: readonly Viewport[] = [
	{ width: 390, height: 844 },
	{ width: 768, height: 1024 },
	{ width: 1280, height: 800 },
	{ width: 1440, height: 900 },
];

/** Longest full-page capture in CSS px (instructions A4.22); taller pages are cut and the cut is reported. */
export const MAX_CAPTURE_HEIGHT = 16_384;

/** Size of the rendered page at one viewport, measured by the browser. */
export interface LayoutMeasure {
	readonly viewport: Viewport;
	readonly contentWidth: number;
}

/**
 * FLR-11 (skills/anti-slop-design/references/tells.md), the part a browser can measure: content wider than the
 * viewport scrolls sideways. Overlap and clipped text still need a look at the screenshots.
 */
export function sidewaysScrollFindings(
	measures: readonly LayoutMeasure[],
): Finding[] {
	return measures
		.filter((m) => m.contentWidth > m.viewport.width)
		.map((m) => ({
			ruleId: "FLR-11",
			tier: "floor",
			severity: "P0",
			message: `The page is ${m.contentWidth} px wide at the ${m.viewport.width} px viewport, so it scrolls sideways.`,
			fix: "Find the element wider than the screen (fixed widths, long words, wide tables or images) and make it fluid: max-width: 100%, flex-wrap, minmax() columns or an overflow-x container for tables.",
		}));
}
