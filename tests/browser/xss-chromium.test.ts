import { afterAll, beforeAll, expect, test } from "bun:test";
import type { Browser, Page } from "playwright-core";
import type { HtmlSanitizer } from "../../src/application/ports/html-sanitizer.ts";
import type { VisualBrowser } from "../../src/application/ports/visual-browser.ts";
import { prepareGeneratedUi } from "../../src/application/use-cases/prepare-generated-ui.ts";
import {
	PREVIEW_CSP_HEADER,
	previewDocument,
} from "../../src/domain/generated-ui/preview-policy.ts";
import { XSS_VECTORS } from "../sanitizer/xss-vectors.ts";
import { launchHarness, realLauncher } from "./harness.ts";

/**
 * Closes gap G11 (ADR-0005 verification): the 45 hostile inputs in a real Chromium with scripts ON, the worst
 * case for the preview. Each layer must stop every vector on its own, and the unprotected control must run some,
 * which proves the harness can see script running. Every element is hovered and clicked.
 */
const URL = "http://xss.invalid/";
const TIMEOUT = 120_000;

let visual: VisualBrowser;
let harness: Browser;
let sanitizer: HtmlSanitizer;

beforeAll(async () => {
	const launch = await realLauncher().launch();
	if (!launch.ok) throw new Error(launch.reason);
	visual = launch.browser;
	sanitizer = visual.sanitizer;
	harness = await launchHarness();
}, TIMEOUT);

afterAll(async () => {
	await visual?.close();
	await harness?.close();
});

/** Labels of the vectors whose markup ran script (a dialog opened) when served as `toDocument(markup)`. */
async function vectorsThatRun(
	toDocument: (markup: string) => Promise<string>,
	csp: string | undefined,
): Promise<string[]> {
	const ran: string[] = [];
	for (const [label, markup] of XSS_VECTORS) {
		const context = await harness.newContext({ javaScriptEnabled: true });
		context.setDefaultTimeout(2_000);
		let fired = false;
		const body = await toDocument(markup);
		await context.route("**/*", (route) =>
			route.request().url() === URL
				? route.fulfill({
						status: 200,
						headers: {
							"content-type": "text/html; charset=utf-8",
							...(csp ? { "content-security-policy": csp } : {}),
						},
						body,
					})
				: route.abort("blockedbyclient"),
		);
		const page = await context.newPage();
		page.on("dialog", (dialog) => {
			fired = true;
			void dialog.dismiss().catch(() => undefined);
		});
		await page.goto(URL, { waitUntil: "load" }).catch(() => undefined);
		await interact(page);
		await page.waitForTimeout(50);
		await context.close();
		if (fired) ran.push(label);
	}
	return ran;
}

async function interact(page: Page): Promise<void> {
	const elements = await page.$$("body *").catch(() => []);
	for (const element of elements) {
		await element.hover({ force: true, timeout: 300 }).catch(() => undefined);
		await element.click({ force: true, timeout: 300 }).catch(() => undefined);
	}
}

const raw = async (markup: string) => markup;
/** Sanitized body in the preview document, minus its CSP meta element, to test the sanitizer on its own. */
const sanitizedOnly = async (markup: string) => {
	const doc = previewDocument((await sanitizer.sanitize(markup)).html);
	const start = doc.indexOf('<meta http-equiv="Content-Security-Policy"');
	const end = doc.indexOf(">", start);
	return doc.slice(0, start) + doc.slice(end + 1);
};
const gated = async (markup: string) => {
	const prepared = await prepareGeneratedUi(
		{
			ok: true,
			text: markup,
			model: "xss",
			usage: { inputTokens: 0, outputTokens: 0 },
		},
		sanitizer,
	);
	if (!prepared.ok) throw new Error(prepared.error.message);
	return prepared.document;
};

test("there are 45 vectors", () => {
	expect(XSS_VECTORS).toHaveLength(45);
});

test(
	"control: raw markup without the CSP runs script, so the harness can see it",
	async () => {
		const ran = await vectorsThatRun(raw, undefined);
		// Printed so the CI log records the control result for the GRC evidence.
		console.log(
			`XSS control (raw, no CSP): ${ran.length} of 45 vectors ran script`,
		);
		// 26 of 45 in Chromium 158 on 2026-12-19; the rest need another browser or are blocked by Chromium itself.
		expect(ran.length).toBeGreaterThanOrEqual(15);
	},
	TIMEOUT,
);

test(
	"CSP alone stops every vector",
	async () => {
		expect(await vectorsThatRun(raw, PREVIEW_CSP_HEADER)).toEqual([]);
	},
	TIMEOUT,
);

test(
	"the in-browser sanitizer alone stops every vector",
	async () => {
		const sample = await sanitizedOnly("<p>x</p>");
		expect(sample).not.toContain("Content-Security-Policy");
		expect(await vectorsThatRun(sanitizedOnly, undefined)).toEqual([]);
	},
	TIMEOUT,
);

test(
	"the full gate (prepareGeneratedUi with the browser sanitizer, CSP meta and header) stops every vector",
	async () => {
		expect(await vectorsThatRun(gated, PREVIEW_CSP_HEADER)).toEqual([]);
	},
	TIMEOUT,
);
