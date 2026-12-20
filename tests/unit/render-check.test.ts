import { expect, test } from "bun:test";
import {
	sidewaysScrollFindings,
	VIEWPORTS,
} from "../../src/domain/visual/render-check.ts";

test("checks the four widths from the brief (B5.4)", () => {
	expect(VIEWPORTS.map((v) => v.width)).toEqual([390, 768, 1280, 1440]);
});

test("FLR-11 is raised only where content is wider than the viewport", () => {
	const [phone, tablet] = VIEWPORTS as [
		(typeof VIEWPORTS)[number],
		(typeof VIEWPORTS)[number],
	];
	expect(
		sidewaysScrollFindings([
			{ viewport: phone, contentWidth: 390 },
			{ viewport: tablet, contentWidth: 768 },
		]),
	).toEqual([]);
	const findings = sidewaysScrollFindings([
		{ viewport: phone, contentWidth: 391 },
		{ viewport: tablet, contentWidth: 768 },
	]);
	expect(findings).toHaveLength(1);
	expect(findings[0]).toMatchObject({
		ruleId: "FLR-11",
		severity: "P0",
		tier: "floor",
	});
	expect(findings[0]?.message).toContain("391 px wide at the 390 px viewport");
});
