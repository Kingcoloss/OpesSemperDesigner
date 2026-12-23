/** Rubric of the independent critique (instructions B5.5, ADR-0008). Same text as references/rubric.md. */
export const DIMENSIONS = [
	{
		id: "hierarchy",
		judge:
			"What the eye meets first, second and third; one primary action per section; states (loading, empty, error) keep that order",
		weak: "Everything competes, or the main task is hard to find",
		good: "The main task is clear within seconds and secondary items step back",
	},
	{
		id: "type",
		judge:
			"Typeface fits the product; sizes come from a scale; line length and line height suit reading",
		weak: "Default face with no recorded reason, or many near-equal sizes",
		good: "Few sizes with clear steps, readable measure, recorded choice",
	},
	{
		id: "spacing",
		judge:
			"Spacing steps, alignment and grouping; related things sit closer than unrelated ones",
		weak: "Uniform gaps everywhere, or items drift off the grid",
		good: "Groups read without boxes and alignment holds at every width",
	},
	{
		id: "motion",
		judge:
			"From the source: purpose, duration (about 120 to 180 ms), easing, reduced-motion handling; no motion at all can be right",
		weak: "Motion as decoration, or slow motion on frequent actions",
		good: "Motion only explains a change and stops for reduced motion",
	},
	{
		id: "accessibility",
		judge:
			"Floor rules: contrast, visible focus, keyboard, labels, target size, live regions",
		weak: "A Floor rule fails",
		good: "No Floor failure found in the screenshots or the source",
	},
	{
		id: "responsive",
		judge:
			"All four widths: no sideways scroll, overlap or clipped text; the layout is rethought, not only stacked",
		weak: "Phone or tablet is broken or clearly an afterthought",
		good: "Every width looks intended and keeps the main task in reach",
	},
	{
		id: "anti-slop",
		judge:
			"Choices fit this product and are recorded; tells from the catalogue; honest content",
		weak: "The page would fit any product after a logo swap",
		good: "Specific to the product; common defaults have a real recorded reason",
	},
] as const;

export type DimensionId = (typeof DIMENSIONS)[number]["id"];

export const SCALE = [
	"0 broken",
	"1 weak",
	"2 uneven",
	"3 good",
	"4 excellent and specific to this product",
] as const;

export const MAX_SCORE = 4;
/** Every dimension needs at least this score for a pass. */
export const PASS_SCORE = 3;
export const MAX_ROUNDS = 3;
/** docs/planning/severity.md rule 3: this many distinct tells make the page a "template". */
export const TEMPLATE_TELLS = 6;
