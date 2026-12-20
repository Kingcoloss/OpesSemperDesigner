import { describe, expect, test } from "bun:test";
import type { ModelResult } from "../../src/application/ports/model-provider.ts";
import {
	verifyVisual,
	verifyVisualUrl,
} from "../../src/application/use-cases/verify-visual.ts";
import { PREVIEW_CSP_HEADER } from "../../src/domain/generated-ui/preview-policy.ts";
import { fakeLauncher } from "./fakes.ts";

const page = (text: string): ModelResult => ({
	ok: true,
	text,
	model: "recorded",
	usage: { inputTokens: 0, outputTokens: 0 },
});

describe("verifyVisual", () => {
	test("captures every width and passes when nothing is measured wrong", async () => {
		const launcher = fakeLauncher();
		const report = await verifyVisual(page("<p>ok</p>"), launcher);
		expect(report.verification).toBe("complete");
		if (report.verification !== "complete") return;
		expect(report.captures.map((c) => c.viewport.width)).toEqual([
			390, 768, 1280, 1440,
		]);
		expect(report.pass).toBe(true);
		expect(report.browser).toBe("fake-browser 1");
		expect(report.mode === "html" && report.sanitizer).toBe("fake-sanitizer@1");
		expect(launcher.log.closed).toBe(1);
	});

	test("the renderer only ever sees the gated document, never raw markup", async () => {
		const launcher = fakeLauncher();
		const report = await verifyVisual(
			page("<p>a</p><script>alert(1)</script>"),
			launcher,
		);
		const [seen] = launcher.log.rendered;
		expect(seen?.document).not.toContain("<script>");
		expect(seen?.document).toContain('http-equiv="Content-Security-Policy"');
		expect(seen?.csp).toBe(PREVIEW_CSP_HEADER);
		expect(
			report.verification === "complete" &&
				report.mode === "html" &&
				report.removed,
		).toEqual([{ kind: "element", name: "script" }]);
	});

	test("sideways scroll at a width is a failing FLR-11 finding", async () => {
		const report = await verifyVisual(
			page("<p>wide</p>"),
			fakeLauncher({
				contentWidth: (v) => (v.width === 390 ? 640 : v.width),
			}),
		);
		expect(report.pass).toBe(false);
		expect(
			report.verification === "complete" &&
				report.findings.map((f) => f.ruleId),
		).toEqual(["FLR-11"]);
	});

	test("URL mode reports the URL, never a sanitizer, and closes the browser", async () => {
		const launcher = fakeLauncher({
			contentWidth: (v) => (v.width === 390 ? 500 : v.width),
		});
		const report = await verifyVisualUrl(
			{ href: "http://localhost:5173/", origin: "http://localhost:5173" },
			launcher,
		);
		expect(report).toMatchObject({
			verification: "complete",
			mode: "url",
			url: "http://localhost:5173/",
			pass: false,
		});
		expect("sanitizer" in report).toBe(false);
		expect(launcher.log.closed).toBe(1);
		const down = await verifyVisualUrl(
			{ href: "http://localhost:1/", origin: "http://localhost:1" },
			fakeLauncher({ renderThrows: "net::ERR_CONNECTION_REFUSED" }),
		);
		expect(down).toEqual({
			verification: "incomplete",
			reason: "Rendering failed: net::ERR_CONNECTION_REFUSED",
			pass: false,
		});
	});

	describe("never a pass without a screenshot at every width", () => {
		const cases: [string, Parameters<typeof fakeLauncher>[0], string][] = [
			["no browser", { launchFails: "no chrome here" }, "no chrome here"],
			[
				"sanitizer failure",
				{ sanitizeThrows: true },
				"The sanitizer failed, so nothing is rendered.",
			],
			[
				"render failure",
				{ renderThrows: "Target closed" },
				"Rendering failed: Target closed",
			],
			["a missing width", { skipWidth: 768 }, "No screenshot at 768 px."],
		];
		for (const [name, options, reason] of cases) {
			test(name, async () => {
				const launcher = fakeLauncher(options);
				const report = await verifyVisual(page("<p>x</p>"), launcher);
				expect(report).toEqual({
					verification: "incomplete",
					reason,
					pass: false,
				});
				if (!options?.launchFails) expect(launcher.log.closed).toBe(1);
			});
		}

		test("a launcher that throws", async () => {
			const report = await verifyVisual(page("<p>x</p>"), {
				launch: () => Promise.reject(new Error("spawn EACCES\nstack")),
			});
			expect(report).toEqual({
				verification: "incomplete",
				reason: "The browser did not start: spawn EACCES",
				pass: false,
			});
		});

		test("oversized or failed model output", async () => {
			const big = await verifyVisual(
				page("x".repeat(300 * 1024)),
				fakeLauncher(),
			);
			expect(big.verification).toBe("incomplete");
			const error = {
				kind: "timeout",
				message: "provider timed out",
				retryable: true,
			} as const;
			expect(await verifyVisual({ ok: false, error }, fakeLauncher())).toEqual({
				verification: "incomplete",
				reason: "provider timed out",
				pass: false,
			});
		});
	});
});

test("tells.md marks FLR-11 as measured by the visual check, with the same severity", async () => {
	const { readFileSync } = await import("node:fs");
	const { resolve } = await import("node:path");
	const { sidewaysScrollFindings, VIEWPORTS } = await import(
		"../../src/domain/visual/render-check.ts"
	);
	const tells = readFileSync(
		resolve(
			import.meta.dir,
			"../../skills/anti-slop-design/references/tells.md",
		),
		"utf8",
	);
	const rows = [
		...tells.matchAll(
			/^\| ([A-Z]{3}-\d{2}) \| (P\d) \|.*\| render \(M4\) \|$/gm,
		),
	];
	expect(rows.map((m) => [m[1], m[2]])).toEqual([["FLR-11", "P0"]]);
	const [finding] = sidewaysScrollFindings([
		{
			viewport: VIEWPORTS[0] ?? { width: 390, height: 844 },
			contentWidth: 999,
		},
	]);
	expect(finding?.severity).toBe("P0");
});
