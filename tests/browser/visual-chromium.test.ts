import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { PlaywrightChromiumLauncher } from "../../src/adapters/browser/playwright-chromium.ts";
import type { VisualBrowser } from "../../src/application/ports/visual-browser.ts";
import { verifyVisual } from "../../src/application/use-cases/verify-visual.ts";
import { VIEWPORTS } from "../../src/domain/visual/render-check.ts";
import { runVisualCli } from "../../src/infrastructure/cli/visual-cli.ts";
import { BROWSER_PATH, pngSize, realLauncher } from "./harness.ts";

const FIXTURES = resolve(import.meta.dir, "../fixtures/visual");
const TIMEOUT = 60_000;

let cwd: string;
beforeAll(() => {
	cwd = mkdtempSync(join(tmpdir(), "opessemper-chromium-"));
	for (const name of ["app.html", "sideways.html"])
		copyFileSync(join(FIXTURES, name), join(cwd, name));
});
afterAll(() => rmSync(cwd, { recursive: true, force: true }));

async function cli(argv: string[]) {
	const out: string[] = [];
	const code = await runVisualCli(argv, {
		stdout: (t) => out.push(t),
		stderr: (t) => out.push(t),
		cwd,
		env: BROWSER_PATH ? { OPESSEMPER_BROWSER: BROWSER_PATH } : {},
	});
	return { code, json: JSON.parse(out.join("\n")) };
}

describe("headless Chromium (M4 exit criteria)", () => {
	test(
		"the fixture app is captured at all four widths and passes",
		async () => {
			const { code, json } = await cli(["app.html", "--format", "json"]);
			expect(json.verification).toBe("complete");
			expect(code).toBe(0);
			expect(json.browser).toStartWith("chromium ");
			expect(json.sanitizer).toBe("dompurify@3.5.1");
			for (const [i, viewport] of VIEWPORTS.entries()) {
				const capture = json.captures[i];
				expect(capture.width).toBe(viewport.width);
				const png = new Uint8Array(readFileSync(join(cwd, capture.screenshot)));
				const size = pngSize(png);
				expect(size.width).toBe(viewport.width);
				expect(size.height).toBe(
					Math.max(viewport.height, capture.contentHeight),
				);
			}
		},
		TIMEOUT,
	);

	test(
		"sideways scroll at 390 px is FLR-11; external assets are reported as not loaded",
		async () => {
			const { code, json } = await cli(["sideways.html", "--format", "json"]);
			expect(code).toBe(1);
			expect(json.findings.map((f: { ruleId: string }) => f.ruleId)).toEqual([
				"FLR-11",
			]);
			expect(json.findings[0].message).toContain("at the 390 px viewport");
			expect(json.blocked.join("\n")).toContain("https://example.com/hero.png");
		},
		TIMEOUT,
	);

	test(
		"a browser that cannot start is incomplete with exit 2",
		async () => {
			const out: string[] = [];
			const code = await runVisualCli(
				["app.html", "--browser", "/nonexistent/chrome"],
				{
					stdout: (t) => out.push(t),
					stderr: (t) => out.push(t),
					cwd,
					env: {},
				},
			);
			expect(code).toBe(2);
			expect(out.join("\n")).toContain("VISUAL VERIFICATION INCOMPLETE");
		},
		TIMEOUT,
	);

	test(
		"nothing is fetched: CSS imports, backgrounds and fonts are blocked and reported",
		async () => {
			const report = await verifyVisual(
				{
					ok: true,
					model: "test",
					usage: { inputTokens: 0, outputTokens: 0 },
					text: `<style>@import url("https://example.com/a.css"); @font-face { font-family: X; src: url("https://example.com/x.woff2"); } body { font-family: X; background: url("/bg.png"); }</style><p>hi</p>`,
				},
				realLauncher(),
			);
			expect(report.verification).toBe("complete");
			const blocked =
				report.verification === "complete" ? report.blocked.join("\n") : "";
			expect(blocked).toContain("https://example.com/a.css");
			expect(blocked).toContain("http://preview.invalid/bg.png");
		},
		TIMEOUT,
	);

	test(
		"scripts are off in the preview even without the sanitizer and the CSP (third layer)",
		async () => {
			const launch = await realLauncher().launch();
			if (!launch.ok) throw new Error(launch.reason);
			const browser: VisualBrowser = launch.browser;
			try {
				const rendered = await browser.render(
					{
						document: `<!doctype html><p>x</p><script>document.body.innerHTML = '<div style="width:3000px">ran</div>';</script>`,
						csp: "",
					},
					[{ width: 390, height: 844 }],
				);
				expect(rendered.captures[0]?.contentWidth).toBe(390);
			} finally {
				await browser.close();
			}
		},
		TIMEOUT,
	);

	test(
		"an explicit browser path is not silently replaced by another browser",
		async () => {
			const launch = await new PlaywrightChromiumLauncher({
				executablePath: "/nonexistent/chrome",
			}).launch();
			expect(launch.ok).toBe(false);
			if (!launch.ok) {
				expect(launch.reason).toContain("/nonexistent/chrome");
				expect(launch.reason).not.toContain("Google Chrome:");
			}
		},
		TIMEOUT,
	);
});
