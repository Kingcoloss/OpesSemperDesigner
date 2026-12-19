import type { Finding } from "../finding.ts";
import { contrastRatio, toHex } from "./color.ts";
import type {
	Color,
	Component,
	ComponentValues,
	DesignContract,
	Token,
	Typography,
} from "./model.ts";

/** WCAG 2.2 SC 1.4.3 minimums. Ratios are compared unrounded: 4.49:1 fails. */
export const MIN_CONTRAST_TEXT = 4.5;
export const MIN_CONTRAST_LARGE_TEXT = 3;
/** Fonts named by tell TYP-01 (skills/anti-slop-design/references/tells.md). */
export const REFLEX_FONTS = [
	"Inter",
	"Roboto",
	"Arial",
	"Space Grotesk",
] as const;
/** A contract whose name starts with this has not been filled in (assets/DESIGN.md). */
export const TEMPLATE_SENTINEL = "TEMPLATE";

const CANONICAL_ORDER = [
	"Overview",
	"Colors",
	"Typography",
	"Layout",
	"Elevation & Depth",
	"Shapes",
	"Motion & Micro-interaction",
	"Voice & Content Strategy",
	"Components",
	"Do's and Don'ts",
];
const PLACEHOLDER_REASON = /^(|-|–|—|\.\.\.|…|todo|tbd|n\/a|none)$/i;

/** All rules for a readable contract. A finding reports an unchosen default or a floor failure. */
export function evaluateContract(
	contract: DesignContract,
	file: string,
): Finding[] {
	return [
		...contrastFindings(contract),
		...gamutFindings(contract),
		...reflexFontFindings(contract),
		...templateFindings(contract),
		...sectionOrderFindings(contract, file),
	];
}

interface Pair {
	readonly subject: string;
	readonly text: Color;
	readonly background: Color;
	readonly large: boolean;
}

function contrastFindings(contract: DesignContract): Finding[] {
	const findings: Finding[] = [];
	for (const pair of contrastPairs(contract)) {
		const result = contrastRatio(pair.text, pair.background);
		const pairText = `text ${describe(pair.text)} on ${describe(pair.background)}`;
		if (!result.ok) {
			findings.push({
				ruleId: "DC-01",
				tier: "floor",
				severity: "P1",
				message: `${pair.subject}: ${pairText} cannot be verified because the background is translucent.`,
				fix: "Give the pair an opaque background token, or record the opaque surface it always sits on as its own component.",
			});
			continue;
		}
		const min = pair.large ? MIN_CONTRAST_LARGE_TEXT : MIN_CONTRAST_TEXT;
		if (result.ratio < min) {
			findings.push({
				ruleId: "FLR-01",
				tier: "floor",
				severity: "P0",
				message: `${pair.subject}: ${pairText} is ${truncate(result.ratio)}:1, below the WCAG 2.2 AA minimum of ${min}:1${pair.large ? " for large text" : ""}.`,
				fix: "Widen the lightness gap between the two tokens (in OKLCH, change L), then run the check again.",
			});
		}
	}
	return findings;
}

/** Component text/background pairs (variants inherit from their base) and `on-X` over `X` colour roles. */
export function contrastPairs(contract: DesignContract): Pair[] {
	const pairs: Pair[] = [];
	for (const [name, values] of withInheritance(contract.components)) {
		if (values.textColor && values.backgroundColor) {
			pairs.push({
				subject: `components.${name}`,
				text: values.textColor.value,
				background: values.backgroundColor.value,
				large: isLargeText(values.typography?.value),
			});
		}
	}
	const byPath = new Map(contract.colors.map((token) => [token.path, token]));
	for (const token of contract.colors) {
		const segments = token.path.split(".");
		const last = segments.at(-1) ?? "";
		if (!last.startsWith("on-")) continue;
		const partner = byPath.get(
			[...segments.slice(0, -1), last.slice(3)].join("."),
		);
		if (partner) {
			pairs.push({
				subject: `${token.path} on ${partner.path}`,
				text: token.value,
				background: partner.value,
				large: false,
			});
		}
	}
	return pairs;
}

/**
 * Variant entries such as `button-primary-hover` inherit unset colours and typography from the
 * longest component name they extend (`button-primary`), so a hover background is checked
 * against the base text colour.
 */
function withInheritance(
	components: readonly Component[],
): Map<string, ComponentValues> {
	const resolved = new Map<string, ComponentValues>();
	const sorted = [...components].sort((a, b) => a.name.length - b.name.length);
	for (const component of sorted) {
		const base = [...resolved.keys()]
			.filter((name) => component.name.startsWith(`${name}-`))
			.sort((a, b) => b.length - a.length)[0];
		const inherited = base ? resolved.get(base) : undefined;
		const values: ComponentValues = { ...component.values };
		const textColor = values.textColor ?? inherited?.textColor;
		const backgroundColor =
			values.backgroundColor ?? inherited?.backgroundColor;
		const typography = values.typography ?? inherited?.typography;
		resolved.set(component.name, {
			...values,
			...(textColor ? { textColor } : {}),
			...(backgroundColor ? { backgroundColor } : {}),
			...(typography ? { typography } : {}),
		});
	}
	return resolved;
}

/** WCAG large text: at least 24 CSS px, or 18.66 px when bold (700+). Unknown sizes count as normal text. */
function isLargeText(typography: Typography | undefined): boolean {
	const size = typography?.fontSize;
	if (!size || size.unit === "em") return false;
	const px = size.unit === "rem" ? size.value * 16 : size.value;
	return px >= 24 || (px >= 18.66 && (typography?.fontWeight ?? 400) >= 700);
}

function gamutFindings(contract: DesignContract): Finding[] {
	return contract.colors
		.filter((token) => !token.ref && !token.value.inGamut)
		.map((token) => ({
			ruleId: "DC-02",
			tier: "finish" as const,
			severity: "P3" as const,
			message: `${token.path}: ${token.value.source} is outside sRGB; contrast was computed on the clipped value ${toHex(token.value)}.`,
			fix: "Reduce chroma until the colour is inside sRGB, or accept that wide-gamut screens show it differently.",
		}));
}

function reflexFontFindings(contract: DesignContract): Finding[] {
	const used = new Map<string, Token<Typography>>();
	for (const token of contract.typography) {
		const first = firstFamily(token.value.fontFamily);
		const reflex = REFLEX_FONTS.find(
			(font) => font.toLowerCase() === first.toLowerCase(),
		);
		if (reflex && !used.has(reflex)) used.set(reflex, token);
	}
	const findings: Finding[] = [];
	for (const [font, token] of used) {
		const recorded = contract.decisions.some(
			(d) =>
				`${d.item} ${d.choice}`.toLowerCase().includes(font.toLowerCase()) &&
				!PLACEHOLDER_REASON.test(d.reason.trim()),
		);
		if (recorded) continue;
		findings.push({
			ruleId: "TYP-01",
			tier: "reflex",
			severity: "P1",
			message: `${token.path}: ${font} is a high-frequency default font and no product-specific reason is recorded.`,
			fix: `Add a row to the decision table (| Item | Choice | Reason |) naming ${font} and why it fits this product, or choose the type voice from the direction.`,
		});
	}
	return findings;
}

function templateFindings(contract: DesignContract): Finding[] {
	if (!contract.name.startsWith(TEMPLATE_SENTINEL)) return [];
	return [
		{
			ruleId: "DC-04",
			tier: "reflex",
			severity: "P1",
			message: `name: "${contract.name}" is the unfilled template; its placeholder tokens are not a design decision.`,
			fix: "Write the brief, pick a direction, replace every token and the decision table, then rename the contract.",
		},
	];
}

function sectionOrderFindings(
	contract: DesignContract,
	file: string,
): Finding[] {
	let lastIndex = -1;
	let lastName = "";
	for (const section of contract.sections) {
		if (!section.canonical) continue;
		const index = CANONICAL_ORDER.indexOf(section.canonical);
		if (index < lastIndex) {
			return [
				{
					ruleId: "DC-03",
					tier: "finish",
					severity: "P2",
					message: `Section "${section.heading}" comes after "${lastName}"; the spec order is ${CANONICAL_ORDER.join(", ")}.`,
					fix: "Move the section so known sections follow the spec order (unknown sections may go anywhere).",
					location: { file, line: section.line, column: 1 },
				},
			];
		}
		lastIndex = index;
		lastName = section.heading;
	}
	return [];
}

export function sectionCanonicalName(heading: string): string | undefined {
	const aliases: Record<string, string> = {
		"brand & style": "Overview",
		"layout & spacing": "Layout",
		elevation: "Elevation & Depth",
		"motion & micro-interactions": "Motion & Micro-interaction",
		motion: "Motion & Micro-interaction",
	};
	const key = heading.trim().toLowerCase();
	return (
		CANONICAL_ORDER.find((name) => name.toLowerCase() === key) ?? aliases[key]
	);
}

function firstFamily(fontFamily: string | undefined): string {
	return (
		(fontFamily ?? "")
			.split(",")[0]
			?.trim()
			.replace(/^["']|["']$/g, "") ?? ""
	);
}

function describe(color: Color): string {
	const hex = toHex(color);
	return color.source.toLowerCase() === hex ? hex : `${color.source} (${hex})`;
}

/** Truncate, never round up, so a failing ratio is never shown as passing. */
function truncate(ratio: number): string {
	return (Math.floor(ratio * 100) / 100).toFixed(2);
}
