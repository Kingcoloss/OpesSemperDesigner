import { describe, expect, test } from "bun:test";
import {
	compareSeverity,
	escalate,
	failsAt,
	type RiskRating,
	type Severity,
	severityFromRisk,
} from "../../src/domain/severity.ts";

describe("severity scale", () => {
	test("P0 is the most severe", () => {
		expect(compareSeverity("P0", "P3")).toBeLessThan(0);
		expect(compareSeverity("P2", "P2")).toBe(0);
	});

	test("default threshold fails P0 and P1 only", () => {
		expect(failsAt("P0")).toBe(true);
		expect(failsAt("P1")).toBe(true);
		expect(failsAt("P2")).toBe(false);
		expect(failsAt("P3")).toBe(false);
	});

	test("P0 fails even at the loosest threshold", () => {
		expect(failsAt("P0", "P0")).toBe(true);
		expect(failsAt("P1", "P0")).toBe(false);
	});

	test("escalate raises one level and caps at P0", () => {
		expect(escalate("P2")).toBe("P1");
		expect(escalate("P0")).toBe("P0");
	});
});

describe("risk matrix matches docs/planning/severity.md", () => {
	// Rows: likelihood 5..1; columns: impact 1..5.
	const matrix: Record<number, Severity[]> = {
		5: ["P2", "P1", "P0", "P0", "P0"],
		4: ["P3", "P2", "P1", "P0", "P0"],
		3: ["P3", "P2", "P2", "P1", "P0"],
		2: ["P3", "P3", "P2", "P2", "P1"],
		1: ["P3", "P3", "P3", "P3", "P2"],
	};
	for (const [likelihood, row] of Object.entries(matrix)) {
		row.forEach((expected, i) => {
			test(`likelihood ${likelihood} x impact ${i + 1} = ${expected}`, () => {
				expect(
					severityFromRisk(
						Number(likelihood) as RiskRating,
						(i + 1) as RiskRating,
					),
				).toBe(expected);
			});
		});
	}
});
