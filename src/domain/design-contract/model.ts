/**
 * Internal design-contract model. Format adapters (DESIGN.md, DTCG) translate to and from
 * this shape; rules only read it. Decision record: docs/adr/0003-design-contract-format.md.
 */

export type DimensionUnit = "px" | "em" | "rem";

export interface Dimension {
	readonly value: number;
	readonly unit: DimensionUnit;
}

/** A colour as written, plus its sRGB value (channels 0..1) used for contrast checks. */
export interface Color {
	readonly source: string;
	readonly r: number;
	readonly g: number;
	readonly b: number;
	readonly alpha: number;
	/** False when the source lies outside sRGB and was clipped for contrast checks. */
	readonly inGamut: boolean;
}

export interface Typography {
	readonly fontFamily?: string;
	readonly fontSize?: Dimension;
	readonly fontWeight?: number;
	readonly lineHeight?: Dimension | number;
	readonly letterSpacing?: Dimension;
	readonly fontFeature?: string;
	readonly fontVariation?: string;
}

export interface Motion {
	readonly durationMs?: number;
	readonly delayMs?: number;
	readonly timingFunction?: string;
}

/** A token value: `ref` is set when the source was a `{path}` reference; `value` is always resolved. */
export interface Token<T> {
	readonly path: string;
	readonly value: T;
	readonly ref?: string;
}

export const COMPONENT_PROPERTIES = [
	"backgroundColor",
	"textColor",
	"typography",
	"rounded",
	"padding",
	"size",
	"height",
	"width",
] as const;
export type ComponentProperty = (typeof COMPONENT_PROPERTIES)[number];

export interface ComponentValues {
	readonly backgroundColor?: Token<Color>;
	readonly textColor?: Token<Color>;
	readonly typography?: Token<Typography>;
	readonly rounded?: Token<Dimension>;
	readonly padding?: Token<Dimension>;
	readonly size?: Token<Dimension>;
	readonly height?: Token<Dimension>;
	readonly width?: Token<Dimension>;
}

export interface Component {
	readonly name: string;
	readonly values: ComponentValues;
}

export interface Section {
	readonly heading: string;
	/** Canonical spec name when the heading is a known section or alias. */
	readonly canonical?: string;
	readonly line: number;
}

/** One row of a Reflex decision table: item, choice, product-specific reason (SKILL.md, B1.1). */
export interface Decision {
	readonly item: string;
	readonly choice: string;
	readonly reason: string;
	readonly line: number;
}

export interface DesignContract {
	readonly specVersion: "alpha";
	readonly name: string;
	readonly description?: string;
	readonly omitted: readonly {
		readonly section: string;
		readonly reason?: string;
	}[];
	readonly colors: readonly Token<Color>[];
	readonly typography: readonly Token<Typography>[];
	readonly rounded: readonly Token<Dimension>[];
	readonly spacing: readonly Token<Dimension | number>[];
	readonly motion: readonly Token<Motion>[];
	readonly components: readonly Component[];
	readonly sections: readonly Section[];
	readonly decisions: readonly Decision[];
}

/** A reason the contract could not be read. Always fails a check, whatever the threshold. */
export interface ContractError {
	readonly code: string;
	readonly message: string;
	readonly path?: string;
	readonly line?: number;
}

export function formatDimension(dimension: Dimension): string {
	return `${dimension.value}${dimension.unit}`;
}
