import type { ContractRead } from "../../application/ports/design-contract-reader.ts";
import type { SchemaValidator } from "../../application/ports/schema-validator.ts";
import { toHex } from "../../domain/design-contract/color.ts";
import {
	type Color,
	type DesignContract,
	type Dimension,
	formatDimension,
	type Motion,
	type Token,
	type Typography,
} from "../../domain/design-contract/model.ts";
import { contractFromTree } from "./google-design-md.ts";

/**
 * Export to the W3C Design Tokens Format Module 2025.10 (DTCG). DTCG is an export target only;
 * DESIGN.md stays the source (ADR-0003). Group names follow `@google/design.md export --format dtcg`
 * (color, spacing, rounded, typography) and add motion as `transition` tokens.
 * Components are not exported: DTCG has no component tokens.
 */
export const DTCG_SCHEMA_URL =
	"https://www.designtokens.org/schemas/2025.10/format.json";
/** Reverse-DNS key for the lossless DESIGN.md source of a token (DTCG `$extensions`). */
export const EXTENSION = "com.github.kingcoloss.opessemperdesigner";

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
type JsonObject = { [key: string]: Json };

export interface DtcgExport {
	readonly tokens: JsonObject;
	/** Tokens or properties DTCG cannot express (kept in `$extensions` where possible). */
	readonly warnings: readonly string[];
}

const GROUP_NAMES: Record<string, string> = {
	colors: "color",
	spacing: "spacing",
	rounded: "rounded",
	typography: "typography",
	motion: "motion",
};

const EASINGS: Record<string, [number, number, number, number]> = {
	linear: [0, 0, 1, 1],
	ease: [0.25, 0.1, 0.25, 1],
	"ease-in": [0.42, 0, 1, 1],
	"ease-out": [0, 0, 0.58, 1],
	"ease-in-out": [0.42, 0, 0.58, 1],
};

export function toDtcg(contract: DesignContract): DtcgExport {
	const warnings: string[] = [];
	const root: JsonObject = {
		$schema: DTCG_SCHEMA_URL,
		$description: contract.description ?? contract.name,
		$extensions: {
			[EXTENSION]: { name: contract.name, specVersion: contract.specVersion },
		},
	};
	const put = (path: string, token: JsonObject) => {
		const [category = "", ...rest] = path.split(".");
		let group = root[GROUP_NAMES[category] ?? category] as
			| JsonObject
			| undefined;
		if (!group) {
			group = {};
			root[GROUP_NAMES[category] ?? category] = group;
		}
		for (const segment of rest.slice(0, -1)) {
			group[segment] ??= {};
			group = group[segment] as JsonObject;
		}
		group[rest.at(-1) ?? ""] = token;
	};

	for (const token of contract.colors) put(token.path, colorToken(token));
	for (const token of [...contract.spacing, ...contract.rounded]) {
		const exported = dimensionToken(token, warnings);
		if (exported) put(token.path, exported);
	}
	for (const token of contract.typography)
		put(token.path, typographyToken(token, warnings));
	for (const token of contract.motion)
		put(token.path, motionToken(token, warnings));
	if (contract.components.length > 0) {
		warnings.push(
			`${contract.components.length} components are not exported: DTCG has no component tokens.`,
		);
	}
	return { tokens: root, warnings };
}

function alias(ref: string): string {
	const [category = "", ...rest] = ref.split(".");
	return `{${[GROUP_NAMES[category] ?? category, ...rest].join(".")}}`;
}

function source(value: Json): JsonObject {
	return { $extensions: { [EXTENSION]: { source: value } } };
}

function colorToken(token: Token<Color>): JsonObject {
	if (token.ref) return { $type: "color", $value: alias(token.ref) };
	const { r, g, b, alpha } = token.value;
	const hex = toHex(token.value);
	const value: JsonObject = {
		colorSpace: "srgb",
		components: [r, g, b].map(round),
		hex,
	};
	if (alpha < 1) value.alpha = round(alpha);
	const lossless = token.value.source === hex && token.value.inGamut;
	return {
		$type: "color",
		$value: value,
		...(lossless ? {} : source(token.value.source)),
	};
}

function dimensionToken(
	token: Token<Dimension | number>,
	warnings: string[],
): JsonObject | undefined {
	if (token.ref) {
		return {
			$type: typeof token.value === "number" ? "number" : "dimension",
			$value: alias(token.ref),
		};
	}
	if (typeof token.value === "number")
		return { $type: "number", $value: token.value };
	if (token.value.unit === "em") {
		warnings.push(
			`${token.path}: em is not a DTCG dimension unit; the token was not exported.`,
		);
		return undefined;
	}
	return {
		$type: "dimension",
		$value: { value: token.value.value, unit: token.value.unit },
	};
}

function typographyToken(
	token: Token<Typography>,
	warnings: string[],
): JsonObject {
	const t = token.value;
	const basePx = t.fontSize ? toPx(t.fontSize) : undefined;
	const value: JsonObject = {};
	if (t.fontFamily) {
		const families = t.fontFamily
			.split(",")
			.map((f) => f.trim().replace(/^["']|["']$/g, ""));
		value.fontFamily = families.length === 1 ? (families[0] ?? "") : families;
	}
	if (t.fontSize && basePx !== undefined)
		value.fontSize = dtcgDimension(t.fontSize);
	if (t.fontWeight !== undefined) value.fontWeight = t.fontWeight;
	const letterPx = t.letterSpacing ? toPx(t.letterSpacing, basePx) : 0;
	if (letterPx !== undefined)
		value.letterSpacing = { value: round(letterPx), unit: "px" };
	if (typeof t.lineHeight === "number") value.lineHeight = t.lineHeight;
	else if (t.lineHeight) {
		const linePx = toPx(t.lineHeight, basePx);
		if (linePx !== undefined && basePx)
			value.lineHeight = round(linePx / basePx);
	}
	for (const property of ["fontSize", "letterSpacing", "lineHeight"] as const) {
		if (t[property] !== undefined && value[property] === undefined) {
			warnings.push(
				`${token.path}.${property}: not convertible to DTCG; kept in $extensions only.`,
			);
		}
	}
	return { $type: "typography", $value: value, ...source(rawTypography(t)) };
}

function motionToken(token: Token<Motion>, warnings: string[]): JsonObject {
	const m = token.value;
	const value: JsonObject = {
		duration: { value: m.durationMs ?? 0, unit: "ms" },
		delay: { value: m.delayMs ?? 0, unit: "ms" },
	};
	const curve = m.timingFunction ? bezier(m.timingFunction) : EASINGS.ease;
	if (curve) value.timingFunction = curve;
	else
		warnings.push(
			`${token.path}: ${m.timingFunction} has no cubic-bezier form; kept in $extensions only.`,
		);
	return { $type: "transition", $value: value, ...source(rawMotion(m)) };
}

function bezier(timing: string): [number, number, number, number] | undefined {
	const keyword = EASINGS[timing];
	if (keyword) return keyword;
	const match = /^cubic-bezier\(([^)]*)\)$/.exec(timing);
	const numbers = match?.[1]?.split(",").map((n) => Number(n.trim()));
	return numbers?.length === 4 && numbers.every(Number.isFinite)
		? (numbers as [number, number, number, number])
		: undefined;
}

function toPx(dimension: Dimension, emBasePx?: number): number | undefined {
	if (dimension.unit === "px") return dimension.value;
	if (dimension.unit === "rem") return dimension.value * 16;
	return emBasePx === undefined ? undefined : dimension.value * emBasePx;
}

function dtcgDimension(dimension: Dimension): JsonObject {
	return { value: dimension.value, unit: dimension.unit };
}

function rawTypography(t: Typography): JsonObject {
	const raw: JsonObject = {};
	if (t.fontFamily !== undefined) raw.fontFamily = t.fontFamily;
	if (t.fontSize) raw.fontSize = formatDimension(t.fontSize);
	if (t.fontWeight !== undefined) raw.fontWeight = t.fontWeight;
	if (t.lineHeight !== undefined) {
		raw.lineHeight =
			typeof t.lineHeight === "number"
				? t.lineHeight
				: formatDimension(t.lineHeight);
	}
	if (t.letterSpacing) raw.letterSpacing = formatDimension(t.letterSpacing);
	if (t.fontFeature !== undefined) raw.fontFeature = t.fontFeature;
	if (t.fontVariation !== undefined) raw.fontVariation = t.fontVariation;
	return raw;
}

function rawMotion(m: Motion): JsonObject {
	const raw: JsonObject = {};
	if (m.durationMs !== undefined) raw.duration = `${m.durationMs}ms`;
	if (m.delayMs !== undefined) raw.delay = `${m.delayMs}ms`;
	if (m.timingFunction !== undefined) raw.timingFunction = m.timingFunction;
	return raw;
}

const round = (n: number) => Math.round(n * 10000) / 10000;

/**
 * Reads a file written by `toDtcg` back into the model, through the same JSON Schema gate as
 * DESIGN.md. Used to prove the export round-trips; general DTCG import is out of scope.
 */
export function fromDtcg(
	input: unknown,
	validator: SchemaValidator,
): ContractRead {
	const root = (input && typeof input === "object" ? input : {}) as JsonObject;
	const meta = ((root.$extensions as JsonObject | undefined)?.[EXTENSION] ??
		{}) as JsonObject;
	const tree: JsonObject = { name: meta.name ?? "" };
	if (meta.specVersion !== undefined) tree.version = meta.specVersion;
	if (
		typeof root.$description === "string" &&
		root.$description !== meta.name
	) {
		tree.description = root.$description;
	}
	for (const [category, group] of Object.entries(GROUP_NAMES)) {
		const node = root[group];
		if (node && typeof node === "object" && !Array.isArray(node))
			tree[category] = readGroup(node);
	}
	return contractFromTree(tree, validator);
}

function readGroup(group: JsonObject): JsonObject {
	const out: JsonObject = {};
	for (const [key, node] of Object.entries(group)) {
		if (
			key.startsWith("$") ||
			!node ||
			typeof node !== "object" ||
			Array.isArray(node)
		)
			continue;
		// Own property even for "__proto__", so the schema sees (and rejects) it.
		Object.defineProperty(out, key, {
			value: "$value" in node ? readToken(node) : readGroup(node),
			enumerable: true,
			writable: true,
			configurable: true,
		});
	}
	return out;
}

function readToken(token: JsonObject): Json {
	const kept = (
		(token.$extensions as JsonObject | undefined)?.[EXTENSION] as
			| JsonObject
			| undefined
	)?.source;
	if (kept !== undefined) return kept;
	const value = token.$value;
	if (typeof value === "string") {
		const [group = "", ...rest] = value.slice(1, -1).split(".");
		const category =
			Object.keys(GROUP_NAMES).find((key) => GROUP_NAMES[key] === group) ??
			group;
		return `{${[category, ...rest].join(".")}}`;
	}
	if (typeof value === "number") return value;
	const object = (value ?? {}) as JsonObject;
	if (typeof object.hex === "string") return object.hex;
	return `${String(object.value)}${String(object.unit)}`;
}
