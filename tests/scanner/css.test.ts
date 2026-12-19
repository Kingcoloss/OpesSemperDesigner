import { describe, expect, test } from "bun:test";
import {
	compounds,
	focusTarget,
	parseCss,
	specificity,
} from "../../src/domain/scanner/css.ts";

describe("parseCss", () => {
	test("reads rules, declarations, !important and absolute offsets", () => {
		const text = "a { color: red; }\n.b:hover{outline:none !important}";
		const sheet = parseCss(text, { base: 100 });
		expect(sheet.rules.map((r) => r.selectors)).toEqual([["a"], [".b:hover"]]);
		const decl = sheet.rules[1]?.declarations[0];
		expect(decl).toEqual({
			property: "outline",
			value: "none",
			important: true,
			offset: 100 + text.indexOf("outline"),
		});
	});

	test("keeps semicolons inside url() and strings, drops comments", () => {
		const sheet = parseCss(
			'.a { background: url(data:image/png;base64,AA); content: "x;y" /* c; */ ; }',
		);
		expect(sheet.rules[0]?.declarations.map((d) => d.value)).toEqual([
			"url(data:image/png;base64,AA)",
			'"x;y"',
		]);
	});

	test("records enclosing at-rules and skips keyframes", () => {
		const sheet = parseCss(
			"@keyframes spin { from { transform: rotate(0) } }\n@media (prefers-reduced-motion: no-preference) { .a { transition: transform 1s } }",
		);
		expect(sheet.rules).toHaveLength(2);
		expect(sheet.rules[1]?.conditions).toEqual([
			"@media (prefers-reduced-motion: no-preference)",
		]);
	});

	test("resolves CSS and SCSS nesting", () => {
		const sheet = parseCss(
			".btn, .link { &:focus { outline: 0 } .icon { width: 1rem } }\n// note\n",
			{ scss: true },
		);
		expect(sheet.rules.map((r) => r.selectors)).toEqual([
			[".btn", ".link"],
			[".btn:focus", ".link:focus"],
			[".btn .icon", ".link .icon"],
		]);
	});

	test("collects Tailwind @apply tokens and inline declarations", () => {
		expect(
			parseCss(".a { @apply focus:outline-none ring-2 !important; }").rules[0]
				?.applies[0]?.tokens,
		).toEqual(["focus:outline-none", "ring-2"]);
		expect(
			parseCss("width: 20px; height:20px").declarations.map((d) => d.property),
		).toEqual(["width", "height"]);
	});
});

describe("selectors", () => {
	test.each([
		["*", [0, 0, 0]],
		["button", [0, 0, 1]],
		[".btn:focus", [0, 2, 0]],
		["#id a[href]::before", [1, 1, 2]],
		[":where(.a) .b", [0, 1, 0]],
		[":is(#a, .b) c:not(.d, .e)", [1, 1, 1]],
		["li:nth-child(2 of .x)", [0, 2, 1]],
	])("specificity(%p)", (selector, expected) => {
		expect(specificity(selector)).toEqual(expected as [number, number, number]);
	});

	test("compounds split on combinators outside brackets", () => {
		expect(compounds('nav > a[title="a b"]:not(.x y) + span')).toEqual([
			"nav",
			">",
			'a[title="a b"]:not(.x y)',
			"+",
			"span",
		]);
	});

	test.each([
		[
			"button:focus",
			{ targetsFocus: true, pointerOnly: false, base: "button" },
		],
		[":focus-visible", { targetsFocus: true, pointerOnly: false, base: "*" }],
		[
			"a:focus:not(:focus-visible)",
			{ targetsFocus: true, pointerOnly: true, base: "a" },
		],
		[
			".field:focus-within input",
			{ targetsFocus: true, focusWithin: true, base: ".field input" },
		],
		[".btn", { targetsFocus: false, base: ".btn" }],
		["a:not(:focus)", { targetsFocus: false, base: "a:not(:focus)" }],
	])("focusTarget(%p)", (selector, expected) => {
		expect(focusTarget(selector)).toMatchObject(expected);
	});
});
