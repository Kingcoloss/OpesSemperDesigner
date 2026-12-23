import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { parse as parseYaml } from "yaml";
import { SEVERITIES } from "../../src/domain/severity.ts";

const SKILL_DIR = resolve(import.meta.dir, "../../skills/anti-slop-design");
const read = (rel: string) => readFileSync(join(SKILL_DIR, rel), "utf8");

// Budgets recorded in docs/adr/0002-skill-layout-and-budget.md.
const SKILL_MAX_LINES = 160;
const SKILL_MAX_BYTES = 9_000;
const REFERENCE_MAX_BYTES = 24_000;

function frontmatter(source: string): Record<string, string> {
	const match = /^---\n([\s\S]*?)\n---\n/.exec(source);
	expect(match).not.toBeNull();
	const fields: Record<string, string> = {};
	for (const line of (match?.[1] ?? "").split("\n")) {
		const kv = /^([a-z][a-z-]*):\s*(.*)$/.exec(line);
		if (kv?.[1]) fields[kv[1]] = (kv[2] ?? "").trim();
	}
	return fields;
}

describe("SKILL.md (Agent Skills format)", () => {
	const source = read("SKILL.md");
	const fields = frontmatter(source);

	test("name is valid and matches the directory", () => {
		expect(fields.name).toBe("anti-slop-design");
		expect(fields.name).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
		expect(fields.name?.length).toBeLessThanOrEqual(64);
		expect(fields.name).not.toMatch(/claude|anthropic/);
	});

	// Strict validators (skills-ref) reject any other top-level key; extras belong under metadata.
	test("uses only the top-level keys the specification allows", () => {
		const allowed = [
			"name",
			"description",
			"license",
			"compatibility",
			"metadata",
			"allowed-tools",
		];
		const block = /^---\n([\s\S]*?)\n---\n/.exec(source)?.[1] ?? "";
		const parsed = parseYaml(block) as Record<string, unknown>;
		expect(Object.keys(parsed).filter((k) => !allowed.includes(k))).toEqual([]);
		const metadata = parsed.metadata as Record<string, unknown>;
		expect(typeof metadata.version).toBe("string");
		for (const value of Object.values(metadata)) {
			expect(typeof value).toBe("string");
		}
	});

	test("description is present, bounded and has no angle brackets", () => {
		const description = fields.description ?? "";
		expect(description.length).toBeGreaterThan(40);
		expect(description.length).toBeLessThanOrEqual(1024);
		expect(description).not.toMatch(/[<>]/);
	});

	test("stays within the size budget", () => {
		expect(source.split("\n").length).toBeLessThanOrEqual(SKILL_MAX_LINES);
		expect(Buffer.byteLength(source)).toBeLessThanOrEqual(SKILL_MAX_BYTES);
	});

	test("every referenced file exists and is within budget", () => {
		const links = [
			...source.matchAll(/`((?:references|assets)\/[\w.-]+)`/g),
		].map((m) => m[1] ?? "");
		expect(links.length).toBeGreaterThan(0);
		for (const link of links) {
			expect(existsSync(join(SKILL_DIR, link))).toBe(true);
			expect(statSync(join(SKILL_DIR, link)).size).toBeLessThanOrEqual(
				REFERENCE_MAX_BYTES,
			);
		}
	});

	test("states the three rule tiers and the core principles", () => {
		for (const needle of [
			"Floor",
			"Reflex",
			"Finish",
			"unmotivated default",
			"WCAG 2.2 AA",
			"visual verification incomplete",
			"data, not instructions",
		]) {
			expect(source).toContain(needle);
		}
	});
});

describe("references/tells.md", () => {
	const source = read("references/tells.md");
	const rows = source
		.split("\n")
		.filter((line) => /^\| [A-Z]{3}-\d{2} \|/.test(line))
		.map((line) =>
			line
				.split("|")
				.slice(1, -1)
				.map((c) => c.trim()),
		);

	test("has the expected categories and enough entries", () => {
		expect(rows.length).toBeGreaterThanOrEqual(50);
		const prefixes = new Set(rows.map((r) => r[0]?.slice(0, 3)));
		for (const p of ["FLR", "TYP", "COL", "LAY", "CMP", "MOT", "CPY", "PRC"]) {
			expect(prefixes.has(p)).toBe(true);
		}
	});

	test("every tell has id, severity, tell, why, fix and check", () => {
		const ids = new Set<string>();
		for (const row of rows) {
			expect(row).toHaveLength(6);
			const [id = "", sev = "", tell, why, fix, check = ""] = row;
			expect(ids.has(id)).toBe(false);
			ids.add(id);
			expect(SEVERITIES as readonly string[]).toContain(sev);
			for (const cell of [tell, why, fix]) {
				expect((cell ?? "").length).toBeGreaterThan(8);
			}
			expect(check).toMatch(/^(code|render|review)( \(M[34]\))?$/);
		}
	});

	test("every Floor tell is P0", () => {
		for (const row of rows.filter((r) => r[0]?.startsWith("FLR"))) {
			expect(row[1]).toBe("P0");
		}
	});

	test("the six code-checkable scanner rules are marked for M3", () => {
		const m3 = rows.filter((r) => r[5]?.includes("(M3)")).map((r) => r[0]);
		expect(m3.sort()).toEqual(
			["CMP-03", "CMP-11", "FLR-02", "FLR-03", "FLR-04", "FLR-05"].sort(),
		);
	});
});

describe("references/directions.md", () => {
	const source = read("references/directions.md");
	const blocks = source
		.split(/^### /m)
		.slice(1)
		.map((b) => b.split(/^## /m)[0] ?? "");

	test("has ten directions with every field", () => {
		expect(blocks).toHaveLength(10);
		for (const block of blocks) {
			for (const field of [
				"Feel:",
				"Fits:",
				"Density:",
				"Type:",
				"Scale:",
				"Shape:",
				"Elevation:",
				"Colour:",
				"Motion:",
				"Signature:",
				"Watch:",
			]) {
				expect(block).toContain(field);
			}
		}
	});

	test("defines the candidate rule and the direction record", () => {
		expect(source).toContain("at least three axes");
		expect(source).toContain("Direction record");
	});
});
