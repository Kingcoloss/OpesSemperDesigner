import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
	DIMENSIONS,
	MAX_ROUNDS,
	SCALE,
} from "../../src/domain/critique/rubric.ts";
import { REVIEWER_TELLS, TELLS } from "../../src/domain/critique/tells.ts";

const SKILL = resolve(import.meta.dir, "../../skills/anti-slop-design");
const read = (rel: string) => readFileSync(resolve(SKILL, rel), "utf8");
const cells = (line: string) =>
	line
		.split("|")
		.slice(1, -1)
		.map((c) => c.trim());

test("the tell list equals references/tells.md", () => {
	const rows = read("references/tells.md")
		.split("\n")
		.filter((l) => /^\| [A-Z]{3}-\d{2} \|/.test(l))
		.map((l) => cells(l).slice(0, 3));
	expect(TELLS.map((t) => [t.id, t.severity, t.title] as string[])).toEqual(
		rows,
	);
});

test("reviewers are not asked about the maker's process", () => {
	expect(REVIEWER_TELLS.length).toBeGreaterThan(50);
	expect(REVIEWER_TELLS.some((t) => t.id.startsWith("PRC-"))).toBe(false);
});

describe("references/rubric.md", () => {
	const source = read("references/rubric.md");
	test("has the same rows and scale as the code", () => {
		const rows = source
			.split("\n")
			.filter((l) => l.startsWith("| ") && !/^\| (Dimension|---)/.test(l))
			.map(cells);
		expect(rows).toEqual(
			DIMENSIONS.map((d) => [d.id, d.judge, d.weak, d.good]),
		);
		expect(source).toContain(`Scale: ${SCALE.join(", ")}.`);
		expect(source).toContain(`At most ${MAX_ROUNDS} rounds`);
	});
});

describe("references/commands.md", () => {
	const source = read("references/commands.md");
	const names = ["shape", "critique", "audit", "polish", "bolder", "quieter"];
	test("documents exactly the six commands, each with steps", () => {
		const sections = source.split(/^## /m).slice(1);
		expect(sections.map((s) => s.split("\n")[0] ?? "")).toEqual(names);
		for (const section of sections) expect(section).toMatch(/^1\. /m);
		const table = source.split("\n").filter((l) => /^\| [a-z]+ \|/.test(l));
		expect(table.map((l) => cells(l)[0] ?? "")).toEqual(names);
	});
	test("SKILL.md names every command", () => {
		for (const name of names) expect(read("SKILL.md")).toContain(`\`${name}\``);
	});
});
