import type { Severity } from "../severity.ts";

/**
 * The tell catalogue as the critique needs it: id, severity and wording of every row in
 * skills/anti-slop-design/references/tells.md. tests/critique/catalogue.test.ts keeps the two in step.
 */
export interface Tell {
	readonly id: string;
	readonly severity: Severity;
	readonly title: string;
}

export const TELLS: readonly Tell[] = [
	{
		id: "FLR-01",
		severity: "P0",
		title:
			"Contrast below WCAG 2.2 AA (4.5:1 text, 3:1 large text and UI parts)",
	},
	{
		id: "FLR-02",
		severity: "P0",
		title: "`outline: none` or `outline: 0` with no replacement focus style",
	},
	{
		id: "FLR-03",
		severity: "P0",
		title:
			"Clickable `div` or `span` (`onClick`) with no role, tabindex or key handler",
	},
	{
		id: "FLR-04",
		severity: "P0",
		title: "Animation or transition with no `prefers-reduced-motion` branch",
	},
	{
		id: "FLR-05",
		severity: "P0",
		title: "Interactive target under 24x24 CSS px (WCAG 2.2, 2.5.8)",
	},
	{
		id: "FLR-06",
		severity: "P0",
		title:
			"Focused element hidden under a sticky header, footer or cookie bar (2.4.11)",
	},
	{
		id: "FLR-07",
		severity: "P0",
		title: "An action possible only by dragging (2.5.7)",
	},
	{
		id: "FLR-08",
		severity: "P0",
		title:
			"Login or recovery that needs a cognitive test, or blocks paste in password fields (3.3.8)",
	},
	{
		id: "FLR-09",
		severity: "P0",
		title:
			"Invented facts: metrics, logos, testimonials, reviews, user counts, press mentions",
	},
	{
		id: "FLR-10",
		severity: "P0",
		title:
			'Form that does not work: "Thank you" without a request, placeholder-only labels, silent errors',
	},
	{
		id: "FLR-11",
		severity: "P0",
		title: "Layout breaks at 390 px: sideways scroll, overlap, clipped text",
	},
	{
		id: "FLR-12",
		severity: "P0",
		title:
			"Keyboard trap, or an action unreachable by keyboard (custom modal without Esc or focus return)",
	},
	{
		id: "TYP-01",
		severity: "P1",
		title: "Unexamined Inter, Roboto, Arial or Space Grotesk as the font",
	},
	{
		id: "TYP-02",
		severity: "P1",
		title: "Tracked uppercase eyebrow above every heading",
	},
	{
		id: "TYP-03",
		severity: "P1",
		title:
			"One word of the headline gradient-filled, italic or accent coloured",
	},
	{
		id: "TYP-04",
		severity: "P2",
		title: "Sizes not drawn from a scale (many near-equal sizes)",
	},
	{
		id: "TYP-05",
		severity: "P2",
		title: "Body lines over about 75 characters or body text under 16 px",
	},
	{
		id: "COL-01",
		severity: "P0",
		title: "Purple or indigo-to-blue gradient as the hero or brand colour",
	},
	{
		id: "COL-02",
		severity: "P1",
		title:
			'Glow blobs, blurred colour orbs, neon on near-black as "AI dark mode"',
	},
	{ id: "COL-03", severity: "P1", title: "Grey text on a coloured background" },
	{
		id: "COL-04",
		severity: "P1",
		title:
			"Second-order default: cream background with a terracotta or clay accent",
	},
	{
		id: "COL-05",
		severity: "P1",
		title: "Second-order default: near-black with one acid accent (lime, neon)",
	},
	{
		id: "COL-06",
		severity: "P2",
		title: "Monospace uppercase labels as chrome on every control",
	},
	{
		id: "COL-07",
		severity: "P2",
		title: "01 / 02 / 03 numbering on sections or cards",
	},
	{
		id: "COL-08",
		severity: "P1",
		title: "Fake window dots (three coloured circles) on cards or mockups",
	},
	{
		id: "COL-09",
		severity: "P2",
		title: "No colour roles: many unrelated hues, accent on everything",
	},
	{
		id: "LAY-01",
		severity: "P1",
		title: "Centred hero: badge, giant H1, grey subline, two buttons",
	},
	{
		id: "LAY-02",
		severity: "P1",
		title: "Three identical icon cards in a row",
	},
	{
		id: "LAY-03",
		severity: "P1",
		title: "Page skeleton of hero, three cards, call to action",
	},
	{
		id: "LAY-04",
		severity: "P2",
		title: "Default bento grid with tile sizes unrelated to importance",
	},
	{ id: "LAY-05", severity: "P2", title: "Cards inside cards" },
	{
		id: "LAY-06",
		severity: "P2",
		title: "Uniform 1px grey border and one radius on every card",
	},
	{
		id: "LAY-07",
		severity: "P2",
		title: "Email sign-up band at the end of every page",
	},
	{
		id: "LAY-08",
		severity: "P1",
		title:
			"App request answered with a marketing hero instead of the working screen",
	},
	{
		id: "CMP-01",
		severity: "P1",
		title:
			"Glass or backdrop blur on content surfaces or behind body text (P0 if text is under 4.5:1)",
	},
	{
		id: "CMP-02",
		severity: "P1",
		title: "AI or chat surface without stop, regenerate or error state",
	},
	{
		id: "CMP-03",
		severity: "P1",
		title:
			'Streamed output not in an `aria-live="polite"` region, or auto-scroll that ignores the reader',
	},
	{ id: "CMP-04", severity: "P1", title: "Emoji used as icons" },
	{
		id: "CMP-05",
		severity: "P2",
		title: "Rounded-square icon tile above every heading",
	},
	{
		id: "CMP-06",
		severity: "P1",
		title:
			"Hand-rolled modal, menu, combobox, tabs or date picker without a recorded reason",
	},
	{
		id: "CMP-07",
		severity: "P1",
		title:
			"Chart with truncated axis, values only on hover or colour-only series",
	},
	{
		id: "CMP-08",
		severity: "P1",
		title:
			"Unscannable table: unaligned numbers, no header or sort, dense or sparse rows",
	},
	{
		id: "CMP-09",
		severity: "P1",
		title:
			"Buried or competing primary action (more than one primary, over three secondary)",
	},
	{
		id: "CMP-10",
		severity: "P1",
		title:
			"Missing states: loading, error, empty, success, disabled, focus-visible",
	},
	{
		id: "CMP-11",
		severity: "P2",
		title: "`:invalid` styling that fires before interaction",
	},
	{ id: "MOT-01", severity: "P2", title: "Fade-up on every element at scroll" },
	{
		id: "MOT-02",
		severity: "P2",
		title:
			"UI feedback outside about 120 to 180 ms, or bounce on utility controls",
	},
	{
		id: "MOT-03",
		severity: "P2",
		title:
			"Animation on high-frequency actions (row hover, typing, toggles used all day)",
	},
	{
		id: "MOT-04",
		severity: "P1",
		title:
			"A non-Baseline feature as the only path (anchor positioning, scroll-driven animation, cross-document view transitions)",
	},
	{
		id: "CPY-01",
		severity: "P1",
		title:
			'Stock phrases: "Elevate your workflow", "Unlock the power of", "Seamlessly", "Supercharge"',
	},
	{
		id: "CPY-02",
		severity: "P2",
		title: 'Em-dash overuse and forced triads ("fast, simple, secure")',
	},
	{
		id: "CPY-03",
		severity: "P1",
		title: 'Error text that only says "Something went wrong"',
	},
	{
		id: "CPY-04",
		severity: "P2",
		title:
			'Generic action labels ("Submit", "Learn more") where a verb and object fit',
	},
	{
		id: "PRC-01",
		severity: "P1",
		title: "One-shot visual generation: the first output ships",
	},
	{
		id: "PRC-02",
		severity: "P1",
		title: "No brief or recorded direction; defaults unrecorded",
	},
	{
		id: "PRC-03",
		severity: "P1",
		title: "Desktop-only check; no render at 390, 768, 1280, 1440",
	},
	{
		id: "PRC-04",
		severity: "P1",
		title: 'Claiming a check ("tested", "WCAG compliant") that did not run',
	},
	{
		id: "PRC-05",
		severity: "P1",
		title: "A design pass that changed logic, routing, handlers or props",
	},
];

const BY_ID = new Map(TELLS.map((t) => [t.id, t]));

export function tell(id: string): Tell | undefined {
	return BY_ID.get(id);
}

/**
 * Tells a reviewer can judge from the packet. PRC-* is about how the work was done, which a reviewer without the
 * maker's context cannot see; the tool raises PRC-02 itself.
 */
export const REVIEWER_TELLS: readonly Tell[] = TELLS.filter(
	(t) => !t.id.startsWith("PRC-"),
);
