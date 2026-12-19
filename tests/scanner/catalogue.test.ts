import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { SCANNER_RULES } from "../../src/domain/scanner/catalogue.ts";

const tells = readFileSync(
	resolve(import.meta.dir, "../../skills/anti-slop-design/references/tells.md"),
	"utf8",
);
const m3Rows = [
	...tells.matchAll(/^\| ([A-Z]{3}-\d{2}) \| (P\d) \|.*\| code \(M3\) \|$/gm),
].map((m) => [m[1], m[2]] as const);

test("tells.md marks exactly the six M3 scanner rules", () => {
	expect(m3Rows.map(([id]) => id).sort()).toEqual([
		"CMP-03",
		"CMP-11",
		"FLR-02",
		"FLR-03",
		"FLR-04",
		"FLR-05",
	]);
});

test("every (M3) tell is implemented with the catalogue's severity", () => {
	for (const [id, severity] of m3Rows) {
		const rule = SCANNER_RULES.find((r) => r.id === id);
		expect(String(rule?.severity)).toBe(String(severity));
	}
});

test("rule ids are unique and every rule has a fix", () => {
	expect(new Set(SCANNER_RULES.map((r) => r.id)).size).toBe(
		SCANNER_RULES.length,
	);
	for (const rule of SCANNER_RULES) expect(rule.fix.length).toBeGreaterThan(20);
});
