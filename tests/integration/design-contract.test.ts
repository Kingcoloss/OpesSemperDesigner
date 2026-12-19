import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
	GoogleDesignMdReader,
	LIMITS,
} from "../../src/adapters/design-contract/google-design-md.ts";
import { AjvSchemaValidator } from "../../src/adapters/validation/ajv-schema-validator.ts";
import { checkDesignContract } from "../../src/application/use-cases/check-design-contract.ts";
import type { DesignContract } from "../../src/domain/design-contract/model.ts";

const reader = new GoogleDesignMdReader(new AjvSchemaValidator());

function md(frontMatter: string, body = "## Overview\n\nFixture.\n"): string {
	return `---\n${frontMatter.trim()}\n---\n\n${body}`;
}

function errorsOf(text: string): string[] {
	const read = reader.read(text);
	return read.ok ? [] : read.errors.map((e) => e.message);
}

function contractOf(text: string): DesignContract {
	const read = reader.read(text);
	if (!read.ok) throw new Error(read.errors.map((e) => e.message).join("\n"));
	return read.contract;
}

function check(text: string) {
	return checkDesignContract(reader, "DESIGN.md", text, "P1");
}

const BASE =
	'name: Fixture\ncolors:\n  primary: "#1f3a2e"\n  on-primary: "#ffffff"';

describe("reader: valid input", () => {
	test("reads the full fixture into the model", () => {
		const contract = contractOf(
			readFileSync("tests/fixtures/design-contract/valid/full.md", "utf8"),
		);
		expect(contract.name).toBe("Harbour Timetable");
		expect(contract.colors.map((c) => c.path)).toContain(
			"colors.light.on-surface",
		);
		expect(contract.colors.find((c) => c.path === "colors.link")?.ref).toBe(
			"colors.primary",
		);
		expect(
			contract.spacing.find((s) => s.path === "spacing.columns")?.value,
		).toBe(12);
		expect(
			contract.spacing.find((s) => s.path === "spacing.gutter")?.value,
		).toEqual({ value: 16, unit: "px" });
		expect(contract.motion[0]?.value).toEqual({
			durationMs: 140,
			delayMs: 0,
			timingFunction: "ease-out",
		});
		const button = contract.components.find((c) => c.name === "button-primary");
		expect(button?.values.typography?.ref).toBe("typography.label-md");
		expect(button?.values.height?.value).toEqual({ value: 44, unit: "px" });
		expect(contract.decisions.map((d) => d.choice)).toContain("Inter");
		expect(contract.sections.map((s) => s.canonical)).toContain(
			"Motion & Micro-interaction",
		);
	});

	test("merges interleaved yaml blocks and ignores yaml inside other fences", () => {
		const contract = contractOf(
			readFileSync(
				"tests/fixtures/design-contract/valid/interleaved.md",
				"utf8",
			),
		);
		expect(
			contract.colors.find((c) => c.path === "colors.primary")?.value.source,
		).toBe("#1F3A2E");
		expect(contract.typography).toHaveLength(1);
	});

	test("accepts section aliases and unknown sections", () => {
		const contract = contractOf(
			md(BASE, "## Brand & Style\n\n## Iconography\n\n## Elevation\n"),
		);
		expect(contract.sections.map((s) => s.canonical ?? s.heading)).toEqual([
			"Overview",
			"Iconography",
			"Elevation & Depth",
		]);
	});
});

describe("reader: rejects what the schema does not allow (additionalProperties: false)", () => {
	test.each([
		[
			"unknown top-level key",
			`${BASE}\nbrand: x`,
			"brand is not an allowed key here",
		],
		[
			"unknown component property",
			`${BASE}\ncomponents:\n  card:\n    borderColor: "#000"`,
			"components.card.borderColor is not an allowed key here",
		],
		[
			"unknown typography property",
			`${BASE}\ntypography:\n  body:\n    fontsize: 16px`,
			"typography.body.fontsize is not an allowed key here",
		],
		[
			"unknown motion property",
			`${BASE}\nmotion:\n  enter:\n    easing: ease`,
			"motion.enter.easing is not an allowed key here",
		],
		["missing name", 'colors:\n  primary: "#000"', "name is required"],
		["wrong spec version", `${BASE}\nversion: beta`, "version"],
		[
			"unquoted hex colour",
			"name: X\ncolors:\n  primary: #123456",
			"quote hex colours",
		],
		["dimension without unit", `${BASE}\nrounded:\n  sm: 4`, "rounded.sm"],
		["unsupported unit", `${BASE}\nspacing:\n  sm: 12pt`, "spacing.sm"],
		[
			"duration in seconds",
			`${BASE}\nmotion:\n  enter:\n    duration: 1s`,
			"a duration in ms",
		],
		[
			"token name with a dot",
			`${BASE}\nrounded:\n  "a.b": 4px`,
			'invalid key "a.b"',
		],
	])("%s", (_name, frontMatter, expected) => {
		expect(errorsOf(md(frontMatter)).join("\n")).toContain(expected);
	});
});

describe("reader: references and structure", () => {
	test.each([
		[
			"broken reference",
			`${BASE}\ncomponents:\n  card:\n    textColor: "{colors.nope}"`,
			"does not point to a token",
		],
		[
			"reference cycle",
			`${BASE}\n  a: "{colors.b}"\n  b: "{colors.a}"`,
			"loops",
		],
		[
			"reference of the wrong type",
			`${BASE}\n  x: "{rounded.sm}"\nrounded:\n  sm: 4px`,
			"is not a colour token",
		],
		[
			"reference to a group",
			`${BASE}\n  light:\n    surface: "#fff"\n  x: "{colors.light}"`,
			"does not point to a token",
		],
		[
			"typography reference to nothing",
			`${BASE}\ncomponents:\n  card:\n    typography: "{typography.body}"`,
			"does not point to a typography token",
		],
		[
			"flat and grouped names that collide",
			`${BASE}\n  tone-light: "#eee"\n  tone:\n    light: "#ddd"`,
			"both flatten to --colors-tone-light",
		],
		[
			"unsupported colour syntax",
			`${BASE}\n  x: "lab(50% 10 10)"`,
			"unsupported colour",
		],
		["named colour", `${BASE}\n  x: rebeccapurple`, "unsupported colour"],
	])("%s", (_name, frontMatter, expected) => {
		expect(errorsOf(md(frontMatter)).join("\n")).toContain(expected);
	});

	test("rejects a top-level key defined in two yaml blocks", () => {
		const text = md(
			BASE,
			'## Colors\n\n```yaml\ncolors:\n  accent: "#000"\n```\n',
		);
		expect(errorsOf(text).join("\n")).toContain(
			'Top-level key "colors" is defined in more than one YAML block',
		);
	});

	test("rejects a duplicate section", () => {
		expect(
			errorsOf(md(BASE, "## Colors\n\n## Overview\n\n## Colors\n"))[0],
		).toContain('Section "Colors" appears twice');
	});

	test("rejects unclosed front matter and unclosed yaml fences", () => {
		expect(errorsOf("---\nname: X\n")[0]).toContain("never closes");
		expect(errorsOf(md(BASE, "```yaml\nspacing:\n  sm: 8px\n"))[0]).toContain(
			"never closed",
		);
	});
});

describe("reader: hostile input (OWASP LLM05, A4.22)", () => {
	test("rejects YAML aliases (entity expansion)", () => {
		expect(errorsOf(md("name: X\nx: &a [1]\ny: *a"))[0]).toContain("Alias");
	});

	test("rejects duplicate keys inside a block", () => {
		expect(errorsOf(md(`${BASE}\n  primary: "#000"`))[0]).toContain("unique");
	});

	test("rejects __proto__ keys", () => {
		expect(errorsOf(md(`${BASE}\n  __proto__: "#000"`)).join("\n")).toContain(
			"invalid key",
		);
		expect(
			errorsOf(md(`${BASE}\n__proto__:\n  polluted: true`)).length,
		).toBeGreaterThan(0);
		expect(({} as Record<string, unknown>).polluted).toBeUndefined();
	});

	test("a top-level __proto__ key cannot smuggle tokens past the schema", () => {
		const text = md(
			'name: X\n__proto__:\n  colors:\n    primary: "#777"\n    on-primary: "#fff"',
		);
		expect(errorsOf(text).join("\n")).toContain(
			"__proto__ is not an allowed key here",
		);
	});

	test("rejects input over the size cap", () => {
		expect(errorsOf(md(BASE, "x".repeat(LIMITS.maxBytes)))[0]).toContain(
			"larger than",
		);
	});

	test("rejects nesting deeper than the spec limit", () => {
		let group = '"#000"';
		for (let i = 0; i < 25; i++) group = `{ g${i}: ${group} }`;
		expect(errorsOf(md(`name: X\ncolors: ${group}`))[0]).toContain(
			"nest deeper",
		);
	});

	test.each([
		[
			"fontFamily",
			"typography:\n  body:\n    fontFamily: 'Inter; } body { display: none'",
		],
		[
			"timingFunction",
			"motion:\n  enter:\n    timingFunction: 'ease; background: url(x)'",
		],
		["colour", 'colors:\n  x: "#000;}*{color:red"'],
		[
			"fontFeature",
			"typography:\n  body:\n    fontFeature: '\"liga\" 0; } a { b: c'",
		],
	])("rejects CSS injection through %s", (_name, frontMatter) => {
		expect(errorsOf(md(`${BASE}\n${frontMatter}`)).length).toBeGreaterThan(0);
	});
});

describe("rules", () => {
	test("contrast under AA is a P0 floor finding and fails the check", () => {
		const result = check(
			md('name: X\ncolors:\n  primary: "#777777"\n  on-primary: "#ffffff"'),
		);
		expect(result.pass).toBe(false);
		expect(result.findings.map((f) => [f.ruleId, f.severity, f.tier])).toEqual([
			["FLR-01", "P0", "floor"],
		]);
		expect(result.findings[0]?.message).toContain("4.47:1");
	});

	test("contrast fails even when the threshold is the loosest (P0)", () => {
		const text = md(
			'name: X\ncolors:\n  primary: "#777777"\n  on-primary: "#ffffff"',
		);
		expect(checkDesignContract(reader, "DESIGN.md", text, "P0").pass).toBe(
			false,
		);
	});

	test("checks component pairs and lets variants inherit from their base", () => {
		const result = check(
			md(
				`${BASE}\ncomponents:\n  button:\n    backgroundColor: "{colors.primary}"\n    textColor: "{colors.on-primary}"\n  button-hover:\n    backgroundColor: "#dddddd"`,
			),
		);
		expect(result.findings.map((f) => f.message)).toEqual([
			expect.stringContaining(
				"components.button-hover: text #ffffff on #dddddd",
			),
		]);
	});

	test("uses the 3:1 minimum for large text", () => {
		const pair = 'colors:\n  bg: "#ffffff"\n  fg: "#949494"';
		const component = (size: string) =>
			`name: X\n${pair}\ntypography:\n  t:\n    fontSize: ${size}\ncomponents:\n  c:\n    backgroundColor: "{colors.bg}"\n    textColor: "{colors.fg}"\n    typography: "{typography.t}"`;
		expect(check(md(component("24px"))).findings).toEqual([]);
		expect(check(md(component("16px"))).findings[0]?.ruleId).toBe("FLR-01");
	});

	test("pairs on-X with X inside the same group", () => {
		const result = check(
			md(
				'name: X\ncolors:\n  dark:\n    surface: "#222222"\n    on-surface: "#444444"',
			),
		);
		expect(result.findings[0]?.message).toContain(
			"colors.dark.on-surface on colors.dark.surface",
		);
	});

	test("a translucent background is reported as unverifiable, not as a pass", () => {
		const result = check(
			md(
				`${BASE}\n  glass: "rgb(255 255 255 / 0.4)"\ncomponents:\n  card:\n    backgroundColor: "{colors.glass}"\n    textColor: "#111111"`,
			),
		);
		expect(result.findings.map((f) => [f.ruleId, f.severity])).toEqual([
			["DC-01", "P1"],
		]);
		expect(result.pass).toBe(false);
	});

	test("TYP-01: a reflex font needs a recorded reason", () => {
		const fm = `${BASE}\ntypography:\n  body:\n    fontFamily: "'Inter', sans-serif"`;
		expect(check(md(fm)).findings.map((f) => f.ruleId)).toEqual(["TYP-01"]);
		const table = (reason: string) =>
			`## Overview\n\n| Item | Choice | Reason |\n| --- | --- | --- |\n| Body font | Inter | ${reason} |\n`;
		expect(check(md(fm, table("TBD"))).findings.map((f) => f.ruleId)).toEqual([
			"TYP-01",
		]);
		expect(
			check(md(fm, table("Matches the operator's signage typeface"))).findings,
		).toEqual([]);
	});

	test("section order is a P2 finding that does not fail the default threshold", () => {
		const result = check(md(BASE, "## Colors\n\n## Overview\n"));
		expect(
			result.findings.map((f) => [f.ruleId, f.severity, f.location?.line]),
		).toEqual([["DC-03", "P2", 10]]);
		expect(result.pass).toBe(true);
	});

	test("out-of-gamut colours are advisory", () => {
		const result = check(
			md('name: X\ncolors:\n  primary: "oklch(70% 0.4 145)"'),
		);
		expect(result.findings.map((f) => [f.ruleId, f.severity])).toEqual([
			["DC-02", "P3"],
		]);
	});

	test("valid fixtures pass", () => {
		for (const name of ["full", "interleaved", "minimal"]) {
			const text = readFileSync(
				`tests/fixtures/design-contract/valid/${name}.md`,
				"utf8",
			);
			expect(check(text)).toMatchObject({
				pass: true,
				errors: [],
				findings: [],
			});
		}
	});

	test("the skill's template reads cleanly and is reported as unfilled", () => {
		const result = check(
			readFileSync("skills/anti-slop-design/assets/DESIGN.md", "utf8"),
		);
		expect(result.errors).toEqual([]);
		expect(result.findings.map((f) => f.ruleId)).toEqual(["DC-04"]);
	});
});
