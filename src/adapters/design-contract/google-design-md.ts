import { parse as parseYaml } from "yaml";
import schema from "../../../schemas/design-contract.v1.schema.json" with {
	type: "json",
};
import type {
	ContractRead,
	DesignContractReader,
} from "../../application/ports/design-contract-reader.ts";
import type {
	JsonSchema,
	SchemaValidator,
} from "../../application/ports/schema-validator.ts";
import { parseColor } from "../../domain/design-contract/color.ts";
import type {
	Color,
	Component,
	ComponentValues,
	ContractError,
	Decision,
	DesignContract,
	Dimension,
	DimensionUnit,
	Motion,
	Section,
	Token,
	Typography,
} from "../../domain/design-contract/model.ts";
import { sectionCanonicalName } from "../../domain/design-contract/rules.ts";

/**
 * Reads our subset of the Google DESIGN.md format, pinned to spec version "alpha" as published in
 * google-labs-code/design.md tag 0.5.0 (commit 326ec860e51fce0241ce4d750df0fe880a374759).
 * This is the only module that knows the file format (ADR-0003).
 */
export const PINNED_SPEC = {
	version: "alpha",
	repository: "https://github.com/google-labs-code/design.md",
	tag: "0.5.0",
	commit: "326ec860e51fce0241ce4d750df0fe880a374759",
	specSha256:
		"8cb9671805be22b27ab12e4613312682716115fd40d6b17b5152dc11e9c99f7a",
} as const;

export const DESIGN_CONTRACT_SCHEMA: JsonSchema = schema;

/** Caps on untrusted input (instructions A4.22). */
export const LIMITS = {
	maxBytes: 256 * 1024,
	maxYamlBlocks: 32,
	/** Spec limit: groups nest at most 20 levels below a category. */
	maxNesting: 22,
	/** Spec limit on reference chains. */
	maxReferenceDepth: 10,
} as const;

const DIMENSION = /^(-?(?:\d+(?:\.\d+)?|\.\d+))(px|em|rem)$/;
const REFERENCE = /^\{([^{}]+)\}$/;

interface Block {
	readonly text: string;
	readonly line: number;
}

interface Body {
	readonly blocks: Block[];
	readonly sections: Section[];
	readonly decisions: Decision[];
	readonly errors: ContractError[];
}

export class GoogleDesignMdReader implements DesignContractReader {
	constructor(private readonly validator: SchemaValidator) {}

	read(input: string): ContractRead {
		if (new TextEncoder().encode(input).length > LIMITS.maxBytes) {
			return fail({
				code: "too-large",
				message: `DESIGN.md is larger than ${LIMITS.maxBytes} bytes.`,
			});
		}
		const body = scan(input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n"));
		if (body.errors.length > 0) return { ok: false, errors: body.errors };
		if (body.blocks.length > LIMITS.maxYamlBlocks) {
			return fail({
				code: "too-many-blocks",
				message: `More than ${LIMITS.maxYamlBlocks} YAML blocks.`,
			});
		}

		const merged = mergeBlocks(body.blocks);
		if (!merged.ok) return { ok: false, errors: merged.errors };
		if (depth(merged.tree) > LIMITS.maxNesting) {
			return fail({
				code: "too-deep",
				message: `Token groups nest deeper than the spec allows (20 levels).`,
			});
		}

		return contractFromTree(merged.tree, this.validator, body);
	}
}

/**
 * Validates a token tree against the JSON Schema, then builds the model. Shared by every format
 * adapter so all of them pass the same gate (instructions A4.23).
 */
export function contractFromTree(
	tree: unknown,
	validator: SchemaValidator,
	prose: Pick<Body, "sections" | "decisions"> = { sections: [], decisions: [] },
): ContractRead {
	const validation = validator.validate(DESIGN_CONTRACT_SCHEMA, tree);
	if (!validation.ok) {
		return {
			ok: false,
			errors: validation.issues.map((issue) => {
				const path = issue.path.slice(1).replaceAll("/", ".");
				const value = valueAt(tree, path);
				const hint =
					value === null
						? " (the value is empty: quote hex colours, because # starts a YAML comment)"
						: "";
				return {
					code: "schema",
					path: path || "(root)",
					message: `${path || "(root)"} ${issue.message}${hint}`,
				};
			}),
		};
	}
	return build(tree as RawTree, prose);
}

function fail(error: ContractError): ContractRead {
	return { ok: false, errors: [error] };
}

/** Splits the file into YAML blocks (front matter, fenced yaml), `##` sections and decision tables. */
function scan(text: string): Body {
	const lines = text.split("\n");
	const blocks: Block[] = [];
	const sections: Section[] = [];
	const decisions: Decision[] = [];
	const errors: ContractError[] = [];
	let i = 0;
	if (lines[0] === "---") {
		const end = lines.indexOf("---", 1);
		if (end === -1) {
			errors.push({
				code: "front-matter",
				line: 1,
				message: "Front matter starts with --- but never closes.",
			});
			return { blocks, sections, decisions, errors };
		}
		blocks.push({ text: lines.slice(1, end).join("\n"), line: 2 });
		i = end + 1;
	}
	for (; i < lines.length; i++) {
		const line = lines[i] ?? "";
		const fence = /^ {0,3}(`{3,}|~{3,})\s*([^\s`]*)/.exec(line);
		if (fence) {
			const marker = fence[1] ?? "```";
			const start = i;
			const close = new RegExp(
				`^ {0,3}${marker[0] === "`" ? "`" : "~"}{${marker.length},}\\s*$`,
			);
			while (++i < lines.length && !close.test(lines[i] ?? ""));
			if ((fence[2] ?? "").toLowerCase() === "yaml") {
				if (i >= lines.length) {
					errors.push({
						code: "fence",
						line: start + 1,
						message: "A ```yaml block is never closed.",
					});
				} else {
					blocks.push({
						text: lines.slice(start + 1, i).join("\n"),
						line: start + 2,
					});
				}
			}
			continue;
		}
		const heading = /^##(?!#)\s+(.*?)(?:\s+#+)?\s*$/.exec(line);
		if (heading) {
			const name = heading[1] ?? "";
			const canonical = sectionCanonicalName(name);
			const key = canonical ?? name.toLowerCase();
			if (
				sections.some((s) => (s.canonical ?? s.heading.toLowerCase()) === key)
			) {
				errors.push({
					code: "duplicate-section",
					line: i + 1,
					message: `Section "${name}" appears twice.`,
				});
			}
			sections.push({
				heading: name,
				line: i + 1,
				...(canonical ? { canonical } : {}),
			});
			continue;
		}
		if (
			isDecisionHeader(line) &&
			/^\s*\|?\s*:?-{3,}/.test(lines[i + 1] ?? "")
		) {
			i += 2;
			for (; i < lines.length && /^\s*\|/.test(lines[i] ?? ""); i++) {
				const [item = "", choice = "", reason = ""] = cells(lines[i] ?? "");
				decisions.push({ item, choice, reason, line: i + 1 });
			}
			i--;
		}
	}
	return { blocks, sections, decisions, errors };
}

function cells(row: string): string[] {
	return row
		.trim()
		.replace(/^\|/, "")
		.replace(/\|$/, "")
		.split(/(?<!\\)\|/)
		.map((cell) => cell.trim());
}

function isDecisionHeader(line: string): boolean {
	if (!/^\s*\|/.test(line)) return false;
	return (
		cells(line)
			.map((c) => c.toLowerCase())
			.join("|") === "item|choice|reason"
	);
}

type RawTree = Record<string, unknown>;

function mergeBlocks(
	blocks: readonly Block[],
): { ok: true; tree: RawTree } | { ok: false; errors: ContractError[] } {
	const tree: RawTree = {};
	const errors: ContractError[] = [];
	for (const block of blocks) {
		let value: unknown;
		try {
			value = parseYaml(block.text, {
				schema: "core",
				uniqueKeys: true,
				maxAliasCount: 0,
				prettyErrors: true,
			});
		} catch (error) {
			const pos =
				(error as { linePos?: [{ line: number }] }).linePos?.[0]?.line ?? 1;
			const reason =
				error instanceof Error
					? (error.message.split("\n")[0] ?? "").replace(
							/ at line \d+, column \d+:?$/,
							"",
						)
					: "unreadable YAML";
			errors.push({
				code: "yaml",
				line: block.line + pos - 1,
				message: `YAML error: ${reason}`,
			});
			continue;
		}
		if (value === null || value === undefined) continue;
		if (typeof value !== "object" || Array.isArray(value)) {
			errors.push({
				code: "yaml",
				line: block.line,
				message: "A YAML block must be a mapping of keys to values.",
			});
			continue;
		}
		for (const [key, entry] of Object.entries(value)) {
			if (Object.hasOwn(tree, key)) {
				errors.push({
					code: "duplicate-key",
					line: block.line,
					path: key,
					message: `Top-level key "${key}" is defined in more than one YAML block.`,
				});
				continue;
			}
			// defineProperty, not assignment: a "__proto__" key must stay an own key the schema rejects,
			// not become the tree's prototype and smuggle inherited tokens past validation.
			Object.defineProperty(tree, key, {
				value: entry,
				enumerable: true,
				writable: true,
				configurable: true,
			});
		}
	}
	return errors.length > 0 ? { ok: false, errors } : { ok: true, tree };
}

function depth(value: unknown): number {
	let max = 0;
	const stack: [unknown, number][] = [[value, 0]];
	while (stack.length > 0) {
		const [node, level] = stack.pop() ?? [undefined, 0];
		max = Math.max(max, level);
		if (node && typeof node === "object") {
			for (const child of Object.values(node)) stack.push([child, level + 1]);
		}
	}
	return max;
}

function valueAt(tree: unknown, path: string): unknown {
	let node = tree;
	for (const key of path.split(".").filter(Boolean)) {
		if (!node || typeof node !== "object" || !Object.hasOwn(node, key))
			return undefined;
		node = (node as RawTree)[key];
	}
	return node;
}

type Category = "colors" | "typography" | "rounded" | "spacing";

/** Builds the internal model from a schema-valid tree: flatten groups, resolve references, parse values. */
function build(
	tree: RawTree,
	body: Pick<Body, "sections" | "decisions">,
): ContractRead {
	const errors: ContractError[] = [];
	const flat = new Map<string, unknown>();
	const cssNames = new Map<string, string>();
	for (const category of [
		"colors",
		"rounded",
		"spacing",
		"typography",
	] as const) {
		flatten(category, tree[category], category, flat, cssNames, errors);
	}

	const resolve = (
		raw: unknown,
		from: string,
	): { value: unknown; ref?: string } | undefined => {
		if (typeof raw !== "string") return { value: raw };
		const first = REFERENCE.exec(raw);
		if (!first) return { value: raw };
		let current: unknown = raw;
		const seen = new Set<string>([from]);
		for (
			let hops = 0;
			typeof current === "string" && REFERENCE.test(current);
			hops++
		) {
			const target = REFERENCE.exec(current)?.[1] ?? "";
			if (hops >= LIMITS.maxReferenceDepth || seen.has(target)) {
				errors.push({
					code: "reference",
					path: from,
					message: `${from}: reference chain from ${raw} loops or is deeper than ${LIMITS.maxReferenceDepth}.`,
				});
				return undefined;
			}
			if (!flat.has(target)) {
				errors.push({
					code: "broken-ref",
					path: from,
					message: `${from}: ${raw} does not point to a token.`,
				});
				return undefined;
			}
			seen.add(target);
			current = flat.get(target);
		}
		return { value: current, ref: first[1] ?? "" };
	};

	const color = (raw: unknown, path: string): Token<Color> | undefined => {
		const resolved = resolve(raw, path);
		if (!resolved) return undefined;
		if (resolved.ref !== undefined && !resolved.ref.startsWith("colors.")) {
			errors.push({
				code: "ref-type",
				path,
				message: `${path}: {${resolved.ref}} is not a colour token.`,
			});
			return undefined;
		}
		const parsed = parseColor(String(resolved.value));
		if (!parsed.ok) {
			errors.push({
				code: "color",
				path,
				message: `${path}: ${parsed.message}`,
			});
			return undefined;
		}
		return token(path, parsed.color, resolved.ref);
	};

	const dimension = (
		raw: unknown,
		path: string,
		allowNumber: boolean,
	): Token<Dimension | number> | undefined => {
		const resolved = resolve(raw, path);
		if (!resolved) return undefined;
		if (
			resolved.ref !== undefined &&
			!/^(rounded|spacing)\./.test(resolved.ref)
		) {
			errors.push({
				code: "ref-type",
				path,
				message: `${path}: {${resolved.ref}} is not a rounded or spacing token.`,
			});
			return undefined;
		}
		if (typeof resolved.value === "number" && allowNumber)
			return token(path, resolved.value, resolved.ref);
		const dim =
			typeof resolved.value === "string"
				? parseDimension(resolved.value)
				: undefined;
		if (!dim) {
			errors.push({
				code: "ref-type",
				path,
				message: `${path}: ${String(raw)} does not resolve to a dimension.`,
			});
			return undefined;
		}
		return token(path, dim, resolved.ref);
	};

	const colors = [...flat]
		.filter(([path]) => path.startsWith("colors."))
		.map(([path, raw]) => color(raw, path));
	const rounded = [...flat]
		.filter(([path]) => path.startsWith("rounded."))
		.map(
			([path, raw]) =>
				dimension(raw, path, false) as Token<Dimension> | undefined,
		);
	const spacing = [...flat]
		.filter(([path]) => path.startsWith("spacing."))
		.map(([path, raw]) => dimension(raw, path, true));
	const typography = [...flat]
		.filter(([path]) => path.startsWith("typography."))
		.map(([path, raw]) => token(path, toTypography(raw as RawTree)));
	const typographyByPath = new Map(typography.map((t) => [t.path, t]));

	const motion = Object.entries(
		(tree.motion ?? {}) as Record<string, RawTree>,
	).map(([name, raw]) => token(`motion.${name}`, toMotion(raw)));

	const components: Component[] = Object.entries(
		(tree.components ?? {}) as Record<string, RawTree>,
	).map(([name, raw]) => {
		const values: Record<string, unknown> = {};
		for (const [prop, value] of Object.entries(raw)) {
			const path = `components.${name}.${prop}`;
			if (prop === "backgroundColor" || prop === "textColor") {
				values[prop] = color(value, path);
			} else if (prop === "typography") {
				const target = REFERENCE.exec(String(value))?.[1] ?? "";
				const found = typographyByPath.get(target);
				if (!found) {
					errors.push({
						code: "broken-ref",
						path,
						message: `${path}: ${String(value)} does not point to a typography token.`,
					});
				}
				values[prop] = found ? token(path, found.value, target) : undefined;
			} else {
				values[prop] = dimension(value, path, false);
			}
		}
		return { name, values: values as ComponentValues };
	});

	if (errors.length > 0) return { ok: false, errors };
	const omitted = (
		(tree.omitted ?? []) as (string | { section: string; reason?: string })[]
	).map((entry) => (typeof entry === "string" ? { section: entry } : entry));
	const contract: DesignContract = {
		specVersion: "alpha",
		name: String(tree.name),
		...(typeof tree.description === "string"
			? { description: tree.description }
			: {}),
		omitted,
		colors: colors as Token<Color>[],
		typography,
		rounded: rounded as Token<Dimension>[],
		spacing: spacing as Token<Dimension | number>[],
		motion,
		components,
		sections: body.sections,
		decisions: body.decisions,
	};
	return { ok: true, contract };
}

function flatten(
	prefix: string,
	node: unknown,
	category: Category,
	flat: Map<string, unknown>,
	cssNames: Map<string, string>,
	errors: ContractError[],
): void {
	if (node === undefined) return;
	const isLeaf =
		typeof node !== "object" ||
		node === null ||
		(category === "typography" &&
			prefix !== category &&
			isTypography(node as RawTree));
	if (isLeaf) {
		const cssName = prefix.replaceAll(".", "-");
		const clash = cssNames.get(cssName);
		if (clash) {
			errors.push({
				code: "collision",
				path: prefix,
				message: `${prefix} and ${clash} both flatten to --${cssName}; rename one of them.`,
			});
			return;
		}
		cssNames.set(cssName, prefix);
		flat.set(prefix, node);
		return;
	}
	for (const [key, child] of Object.entries(node as RawTree)) {
		flatten(`${prefix}.${key}`, child, category, flat, cssNames, errors);
	}
}

/** Same rule as the schema: a typography token is an object with no object values; anything else is a group. */
function isTypography(node: RawTree): boolean {
	return Object.values(node).every(
		(value) => value === null || typeof value !== "object",
	);
}

function token<T>(path: string, value: T, ref?: string): Token<T> {
	return ref === undefined ? { path, value } : { path, value, ref };
}

export function parseDimension(text: string): Dimension | undefined {
	const match = DIMENSION.exec(text);
	if (!match) return undefined;
	return { value: Number(match[1]), unit: match[2] as DimensionUnit };
}

function toTypography(raw: RawTree): Typography {
	const lineHeight = raw.lineHeight;
	const typography: Record<string, unknown> = {
		fontFamily: raw.fontFamily,
		fontSize:
			typeof raw.fontSize === "string"
				? parseDimension(raw.fontSize)
				: undefined,
		fontWeight:
			raw.fontWeight === undefined ? undefined : Number(raw.fontWeight),
		lineHeight:
			typeof lineHeight === "string" ? parseDimension(lineHeight) : lineHeight,
		letterSpacing:
			typeof raw.letterSpacing === "string"
				? parseDimension(raw.letterSpacing)
				: undefined,
		fontFeature: raw.fontFeature,
		fontVariation: raw.fontVariation,
	};
	return Object.fromEntries(
		Object.entries(typography).filter(([, v]) => v !== undefined),
	) as Typography;
}

function toMotion(raw: RawTree): Motion {
	const ms = (value: unknown) =>
		typeof value === "string" ? Number.parseFloat(value) : undefined;
	const motion: Record<string, unknown> = {
		durationMs: ms(raw.duration),
		delayMs: ms(raw.delay),
		timingFunction: raw.timingFunction,
	};
	return Object.fromEntries(
		Object.entries(motion).filter(([, v]) => v !== undefined),
	) as Motion;
}
