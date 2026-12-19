import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import {
	type Browser,
	type BrowserContext,
	chromium,
	type LaunchOptions,
	type Page,
} from "playwright-core";
import type {
	HtmlSanitizer,
	SanitizedHtml,
} from "../../application/ports/html-sanitizer.ts";
import type {
	BrowserLaunch,
	BrowserLauncher,
	Capture,
	RenderResult,
	VisualBrowser,
} from "../../application/ports/visual-browser.ts";
import {
	MAX_CAPTURE_HEIGHT,
	type Viewport,
} from "../../domain/visual/render-check.ts";
import {
	PREVIEW_SANITIZER_CONFIG,
	type RawRemoved,
	toRemovedItems,
} from "../sanitizer/dompurify-sanitizer.ts";

/** `.invalid` never resolves (RFC 6761); the document is served from memory by request interception. */
const PREVIEW_URL = "http://preview.invalid/";

/**
 * No proxy and no DNS: even requests that skip interception, such as preconnects, cannot leave the machine
 * (instructions A4.21). Interception then refuses every request except the preview document.
 */
const NETWORK_DENY_ARGS = [
	"--no-proxy-server",
	"--host-resolver-rules=MAP * ~NOTFOUND",
];

const MAX_BLOCKED = 20;
const MAX_NOTE = 200;

export interface ChromiumOptions {
	/** A Chrome or Chromium binary. Without it, installed Google Chrome is tried, then Playwright's Chromium. */
	readonly executablePath?: string;
	/** Limit for starting the browser and for each page load and screenshot (instructions A4.22). */
	readonly timeoutMs?: number;
}

/** Starts headless Chromium through playwright-core (ADR-0006). The browser itself is not bundled. */
export class PlaywrightChromiumLauncher implements BrowserLauncher {
	constructor(private readonly options: ChromiumOptions = {}) {}

	async launch(): Promise<BrowserLaunch> {
		const timeout = this.options.timeoutMs ?? 30_000;
		const candidates: { label: string; options: LaunchOptions }[] = this.options
			.executablePath
			? [
					{
						label: this.options.executablePath,
						options: { executablePath: this.options.executablePath },
					},
				]
			: [
					{ label: "Google Chrome", options: { channel: "chrome" } },
					{ label: "Playwright Chromium", options: {} },
				];
		const failures: string[] = [];
		for (const candidate of candidates) {
			let browser: Browser;
			try {
				browser = await chromium.launch({
					...candidate.options,
					headless: true,
					timeout,
					args: NETWORK_DENY_ARGS,
				});
			} catch (error) {
				failures.push(`${candidate.label}: ${firstLine(error)}`);
				continue;
			}
			try {
				const sanitizer = await BrowserSanitizer.start(browser, timeout);
				return {
					ok: true,
					browser: new ChromiumVisualBrowser(browser, sanitizer, timeout),
				};
			} catch (error) {
				await browser.close().catch(() => undefined);
				failures.push(
					`${candidate.label}: the sanitizer did not start: ${firstLine(error)}`,
				);
			}
		}
		return {
			ok: false,
			reason: `No usable Chrome or Chromium (${failures.join("; ")}). Install Google Chrome, or point --browser or OPESSEMPER_BROWSER at a Chrome or Chromium binary.`,
		};
	}
}

/**
 * DOMPurify running in a blank page of the same browser that renders, so the sanitizer parses with the renderer's
 * own HTML parser (ADR-0006). The page has no content of its own and no network.
 */
class BrowserSanitizer implements HtmlSanitizer {
	private constructor(
		readonly id: string,
		private readonly page: Page,
	) {}

	static async start(
		browser: Browser,
		timeout: number,
	): Promise<BrowserSanitizer> {
		const context = await browser.newContext({ serviceWorkers: "block" });
		context.setDefaultTimeout(timeout);
		await context.route("**/*", (route) => route.abort("blockedbyclient"));
		const page = await context.newPage();
		const source = readFileSync(
			createRequire(import.meta.url).resolve("dompurify/purify.min.js"),
			"utf8",
		);
		await page.addScriptTag({ content: source });
		const version = await page.evaluate(
			() =>
				(globalThis as unknown as { DOMPurify: { version: string } }).DOMPurify
					.version,
		);
		return new BrowserSanitizer(`dompurify@${version}`, page);
	}

	async sanitize(html: string): Promise<SanitizedHtml> {
		const { ALLOWED_URI_REGEXP, ...config } = PREVIEW_SANITIZER_CONFIG;
		const out: unknown = await this.page.evaluate(
			([markup, uriSource, uriFlags, rest]) => {
				interface Purify {
					sanitize(html: string, config: object): string;
					removed: {
						element?: { nodeName: string };
						attribute?: { name: string } | null;
						from?: { nodeName: string };
					}[];
				}
				const purify = (globalThis as unknown as { DOMPurify: Purify })
					.DOMPurify;
				const clean = purify.sanitize(markup, {
					...rest,
					ALLOWED_URI_REGEXP: new RegExp(uriSource, uriFlags),
				});
				const removed = purify.removed.map((item) =>
					item.element
						? { element: item.element.nodeName }
						: {
								attribute: item.attribute?.name ?? "",
								from: item.from?.nodeName ?? "",
							},
				);
				return { html: clean, removed };
			},
			[
				html,
				ALLOWED_URI_REGEXP.source,
				ALLOWED_URI_REGEXP.flags,
				config,
			] as const,
		);
		return checkSanitized(out);
	}
}

/** The page's answer is checked before use, so a broken page fails closed instead of passing markup on. */
function checkSanitized(out: unknown): SanitizedHtml {
	if (
		typeof out !== "object" ||
		out === null ||
		typeof (out as { html?: unknown }).html !== "string" ||
		!Array.isArray((out as { removed?: unknown }).removed)
	) {
		throw new Error("The browser sanitizer returned an unexpected value.");
	}
	const { html, removed } = out as { html: string; removed: unknown[] };
	const raw: RawRemoved[] = [];
	for (const item of removed) {
		const r = item as Record<string, unknown>;
		if (typeof r.element === "string") raw.push({ element: r.element });
		else if (typeof r.attribute === "string" && r.attribute !== "")
			raw.push({ attribute: r.attribute, from: String(r.from ?? "") });
	}
	return { html, removed: toRemovedItems(raw) };
}

class ChromiumVisualBrowser implements VisualBrowser {
	readonly id: string;

	constructor(
		private readonly browser: Browser,
		readonly sanitizer: HtmlSanitizer,
		private readonly timeout: number,
	) {
		this.id = `chromium ${browser.version()}`;
	}

	async render(
		preview: { readonly document: string; readonly csp: string },
		viewports: readonly Viewport[],
	): Promise<RenderResult> {
		const blocked = new Set<string>();
		const captures: Capture[] = [];
		for (const viewport of viewports) {
			const context = await this.browser.newContext({
				viewport,
				deviceScaleFactor: 1,
				// Third layer after the sanitizer and the CSP: scripts are off in the preview.
				javaScriptEnabled: false,
				serviceWorkers: "block",
				acceptDownloads: false,
			});
			try {
				captures.push(
					await this.capture(context, preview, viewport, (note) => {
						if (blocked.size < MAX_BLOCKED)
							blocked.add(note.slice(0, MAX_NOTE));
					}),
				);
			} finally {
				await context.close();
			}
		}
		return { captures, blocked: [...blocked] };
	}

	private async capture(
		context: BrowserContext,
		preview: { readonly document: string; readonly csp: string },
		viewport: Viewport,
		block: (note: string) => void,
	): Promise<Capture> {
		context.setDefaultTimeout(this.timeout);
		await context.route("**/*", (route) => {
			const request = route.request();
			if (request.url() === PREVIEW_URL && request.isNavigationRequest()) {
				return route.fulfill({
					status: 200,
					headers: {
						"content-type": "text/html; charset=utf-8",
						"content-security-policy": preview.csp,
					},
					body: preview.document,
				});
			}
			block(`network: ${request.url()}`);
			return route.abort("blockedbyclient");
		});
		const page = await context.newPage();
		page.on("console", (message) => {
			const text = message.text();
			if (
				message.type() === "error" &&
				text.includes("Content Security Policy")
			)
				block(`csp: ${text}`);
		});
		await page.goto(PREVIEW_URL, { waitUntil: "load" });
		const cdp = await context.newCDPSession(page);
		const metrics = (await cdp.send("Page.getLayoutMetrics")) as {
			cssContentSize: { width: number; height: number };
		};
		const contentWidth = Math.ceil(metrics.cssContentSize.width);
		const contentHeight = Math.ceil(metrics.cssContentSize.height);
		const clipped = contentHeight > MAX_CAPTURE_HEIGHT;
		const png = await page.screenshot({
			type: "png",
			fullPage: true,
			animations: "disabled",
			caret: "hide",
			...(clipped
				? {
						clip: {
							x: 0,
							y: 0,
							width: Math.max(contentWidth, viewport.width),
							height: MAX_CAPTURE_HEIGHT,
						},
					}
				: {}),
		});
		return {
			viewport,
			contentWidth,
			contentHeight,
			clipped,
			png: new Uint8Array(png),
		};
	}

	async close(): Promise<void> {
		await this.browser.close();
	}
}

function firstLine(error: unknown): string {
	const text = error instanceof Error ? error.message : String(error);
	return (text.trim().split("\n")[0] ?? "").slice(0, MAX_NOTE);
}
