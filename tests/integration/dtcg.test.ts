import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import {
	EXTENSION,
	fromDtcg,
	toDtcg,
} from "../../src/adapters/design-contract/dtcg.ts";
import { GoogleDesignMdReader } from "../../src/adapters/design-contract/google-design-md.ts";
import { AjvSchemaValidator } from "../../src/adapters/validation/ajv-schema-validator.ts";
import type { DesignContract } from "../../src/domain/design-contract/model.ts";

const validator = new AjvSchemaValidator();
const reader = new GoogleDesignMdReader(validator);
const FIXTURES = "tests/fixtures/design-contract/valid";

function read(text: string): DesignContract {
	const result = reader.read(text);
	if (!result.ok)
		throw new Error(result.errors.map((e) => e.message).join("\n"));
	return result.contract;
}

/** Token content that DTCG carries; components and prose are out of scope for the export. */
function tokens(contract: DesignContract) {
	return {
		name: contract.name,
		description: contract.description,
		colors: contract.colors,
		typography: contract.typography,
		rounded: contract.rounded,
		spacing: contract.spacing,
		motion: contract.motion,
	};
}

describe("DTCG export", () => {
	for (const file of readdirSync(FIXTURES).filter((f) => f.endsWith(".md"))) {
		test(`round-trips ${file}`, () => {
			const original = read(readFileSync(`${FIXTURES}/${file}`, "utf8"));
			const exported = toDtcg(original);
			const json = JSON.parse(JSON.stringify(exported.tokens));
			const back = fromDtcg(json, validator);
			if (!back.ok)
				throw new Error(back.errors.map((e) => e.message).join("\n"));
			expect(tokens(back.contract)).toEqual(tokens(original));
			expect(toDtcg(back.contract).tokens).toEqual(exported.tokens);
		});
	}

	const full = toDtcg(read(readFileSync(`${FIXTURES}/full.md`, "utf8")));
	const tree = full.tokens as Record<
		string,
		Record<string, Record<string, unknown>>
	>;

	test("uses DTCG group names, types and aliases", () => {
		expect(full.tokens.$schema).toBe(
			"https://www.designtokens.org/schemas/2025.10/format.json",
		);
		expect(tree.color?.["on-primary"]).toMatchObject({
			$type: "color",
			$value: { colorSpace: "srgb", components: [1, 1, 1], hex: "#ffffff" },
		});
		expect(tree.color?.link).toEqual({
			$type: "color",
			$value: "{color.primary}",
		});
		expect(tree.spacing?.columns).toEqual({ $type: "number", $value: 12 });
		expect(tree.rounded?.sm).toEqual({
			$type: "dimension",
			$value: { value: 4, unit: "px" },
		});
	});

	test("keeps the OKLCH source where sRGB is lossy", () => {
		expect(tree.color?.primary?.$extensions).toEqual({
			[EXTENSION]: { source: "oklch(38% 0.07 230)" },
		});
	});

	test("converts typography to DTCG units and motion to transition tokens", () => {
		expect(tree.typography?.["headline-lg"]?.$value).toEqual({
			fontFamily: ["Source Serif 4", "Georgia", "serif"],
			fontSize: { value: 2, unit: "rem" },
			fontWeight: 600,
			letterSpacing: { value: -0.32, unit: "px" },
			lineHeight: 1.15,
		});
		expect(tree.typography?.["body-md"]?.$value).toMatchObject({
			lineHeight: 1.5,
		});
		expect(tree.motion?.["state-change"]).toMatchObject({
			$type: "transition",
			$value: {
				duration: { value: 140, unit: "ms" },
				delay: { value: 0, unit: "ms" },
				timingFunction: [0, 0, 0.58, 1],
			},
		});
	});

	test("warns about what DTCG cannot hold", () => {
		expect(full.warnings).toContain(
			"3 components are not exported: DTCG has no component tokens.",
		);
		const em = toDtcg(
			read(
				"---\nname: X\nspacing:\n  gap: 1em\nmotion:\n  tick:\n    timingFunction: steps(4)\n---\n",
			),
		);
		expect(em.warnings).toEqual([
			"spacing.gap: em is not a DTCG dimension unit; the token was not exported.",
			"motion.tick: steps(4) has no cubic-bezier form; kept in $extensions only.",
		]);
	});

	test("import rejects a __proto__ group", () => {
		const meta = `"$extensions": {"${EXTENSION}": {"name": "X"}}`;
		const token = '{"$value": {"hex": "#000000"}}';
		const clean = JSON.parse(`{${meta}, "color": {"y": ${token}}}`);
		expect(fromDtcg(clean, validator).ok).toBe(true);
		const hostile = JSON.parse(
			`{${meta}, "color": {"__proto__": {"x": ${token}}}}`,
		);
		const result = fromDtcg(hostile, validator);
		expect(result.ok ? "" : result.errors[0]?.message).toContain(
			'invalid key "__proto__"',
		);
	});

	test("import passes the same schema gate as DESIGN.md", () => {
		const result = fromDtcg(
			{ color: { $type: "color", x: { $value: "url(javascript:alert(1))" } } },
			validator,
		);
		expect(result.ok).toBe(false);
	});
});
