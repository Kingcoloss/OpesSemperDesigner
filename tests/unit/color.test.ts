import { describe, expect, test } from "bun:test";
import {
	contrastRatio,
	parseColor,
	relativeLuminance,
	toHex,
} from "../../src/domain/design-contract/color.ts";
import type { Color } from "../../src/domain/design-contract/model.ts";

function color(source: string): Color {
	const parsed = parseColor(source);
	if (!parsed.ok) throw new Error(parsed.message);
	return parsed.color;
}

function ratio(text: string, background: string): number {
	const result = contrastRatio(color(text), color(background));
	if (!result.ok) throw new Error(result.reason);
	return result.ratio;
}

describe("parseColor", () => {
	test.each([
		["#fff", "#ffffff"],
		["#1A1C1E", "#1a1c1e"],
		["rgb(255, 0, 0)", "#ff0000"],
		["rgb(0 128 0)", "#008000"],
		["rgb(100% 0% 0% / 50%)", "#ff0000"],
		["hsl(120, 100%, 25%)", "#008000"],
		["hsl(240 100% 50%)", "#0000ff"],
		["oklch(62.796% 0.25768 29.2339)", "#ff0000"],
		["oklch(0% 0 0)", "#000000"],
		["oklch(100% 0 0)", "#ffffff"],
		["oklab(0.62796 0.22486 0.12585)", "#ff0000"],
	])("%s converts to %s", (source, hex) => {
		expect(toHex(color(source))).toBe(hex);
	});

	test("keeps alpha from hex, functional and slash syntax", () => {
		expect(color("#ff000080").alpha).toBeCloseTo(0.502, 3);
		expect(color("rgba(0, 0, 0, 0.25)").alpha).toBe(0.25);
		expect(color("oklch(50% 0.1 200 / 40%)").alpha).toBeCloseTo(0.4, 6);
	});

	test("flags colours outside sRGB and clips them", () => {
		const vivid = color("oklch(70% 0.4 145)");
		expect(vivid.inGamut).toBe(false);
		for (const channel of [vivid.r, vivid.g, vivid.b]) {
			expect(channel).toBeGreaterThanOrEqual(0);
			expect(channel).toBeLessThanOrEqual(1);
		}
		expect(color("oklch(38% 0.07 230)").inGamut).toBe(true);
	});

	test.each([
		"red",
		"lab(50% 10 10)",
		"color-mix(in srgb, red, blue)",
		"hwb(0 0% 0%)",
		"#12345",
		"rgb(1, 2)",
		"oklch(50%, 0.1, 20)",
		"rgb(1 2 3 / 4 / 5)",
		"rgb(a b c)",
	])("rejects %s", (source) => {
		expect(parseColor(source).ok).toBe(false);
	});
});

describe("WCAG 2 contrast", () => {
	test("matches known reference ratios", () => {
		expect(ratio("#000000", "#ffffff")).toBeCloseTo(21, 6);
		expect(ratio("#ffffff", "#ffffff")).toBeCloseTo(1, 6);
		expect(ratio("#777777", "#ffffff")).toBeCloseTo(4.478, 3);
		expect(ratio("#767676", "#ffffff")).toBeCloseTo(4.542, 3);
	});

	test("is symmetric", () => {
		expect(ratio("#3366cc", "#f5f5f5")).toBeCloseTo(
			ratio("#f5f5f5", "#3366cc"),
			10,
		);
	});

	test("composites translucent text over the background", () => {
		expect(ratio("rgb(0 0 0 / 0.5)", "#ffffff")).toBeCloseTo(
			ratio("#808080", "#ffffff"),
			1,
		);
	});

	test("refuses to claim a ratio over a translucent background", () => {
		expect(
			contrastRatio(color("#000"), color("rgb(255 255 255 / 0.5)")),
		).toEqual({
			ok: false,
			reason: "translucent-background",
		});
	});

	test("relative luminance of white is 1 and black is 0", () => {
		expect(relativeLuminance(color("#fff"))).toBeCloseTo(1, 10);
		expect(relativeLuminance(color("#000"))).toBe(0);
	});
});
