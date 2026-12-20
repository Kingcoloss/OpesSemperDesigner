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
import type { LocalUrl } from "../../domain/visual/local-url.ts";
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
/**
 * For a local dev server (ADR-0007): every request goes to a proxy address where nothing listens, except the dev
 * server's own host and port. `<-loopback>` stops Chrome's built-in loopback bypass, so other local ports fail too.
 * This holds for redirect hops and anything else that request interception does not see.
 */
function devServerArgs(origin: string): string[] {
	const url = new URL(origin);
	const port = url.port || (url.protocol === "https:" ? "443" : "80");
	return [
		"--proxy-server=http://127.0.0.1:9",
		`--proxy-bypass-list=<-loopback>;${url.hostname}:${port}`,
		"--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost , EXCLUDE 127.0.0.1 , EXCLUDE [::1]",
	];
}

const MAX_BLOCKED = 20;
const MAX_NOTE = 200;

export interface ChromiumOptions {
	/** A Chrome or Chromium binary. Without it, installed Google Chrome is tried, then Playwright's Chromium. */
	readonly executablePath?: string;
	/** Limit for starting the browser and for each page load and screenshot (instructions A4.22). */
	readonly timeoutMs?: number;
	/** The dev server origin renderUrl may reach (ADR-0007). Without it the browser reaches nothing at all. */
	readonly allowOrigin?: string;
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
					args: this.options.allowOrigin
						? devServerArgs(this.options.allowOrigin)
						: NETWORK_DENY_ARGS,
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

	render(
		preview: { readonly document: string; readonly csp: string },
		viewports: readonly Viewport[],
	): Promise<RenderResult> {
		return this.each(
			viewports,
			// Third layer after the sanitizer and the CSP: scripts are off in the preview.
			{ javaScriptEnabled: false },
			async (context, page, block) => {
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
				page.on("console", (message) => {
					const text = message.text();
					if (
						message.type() === "error" &&
						text.includes("Content Security Policy")
					)
						block(`csp: ${text}`);
				});
				await page.goto(PREVIEW_URL, { waitUntil: "load" });
			},
		);
	}

	renderUrl(
		target: LocalUrl,
		viewports: readonly Viewport[],
	): Promise<RenderResult> {
		return this.each(
			viewports,
			{ javaScriptEnabled: true },
			async (context, page, block) => {
				await context.route("**/*", (route) => {
					const url = route.request().url();
					if (originOf(url) === target.origin) return route.continue();
					block(`network: ${url}`);
					return route.abort("blockedbyclient");
				});
				// The page's own script runs, so it must not open windows or wait on a dialog.
				context.on("page", (popup) => {
					if (popup !== page) void popup.close().catch(() => undefined);
				});
				page.on("dialog", (dialog) => {
					void dialog.dismiss().catch(() => undefined);
				});
				await page.goto(target.href, { waitUntil: "load" });
				// Dev servers keep sockets open for hot reload, so network idle may never come; wait briefly.
				await page
					.waitForLoadState("networkidle", { timeout: SETTLE_MS })
					.catch(() => undefined);
				if (originOf(page.url()) !== target.origin) {
					throw new Error(
						`The page left ${target.origin} (now at ${originOf(page.url())}).`,
					);
				}
			},
		);
	}

	/** One fresh context per viewport: load with `load`, then measure and take a full-page screenshot. */
	private async each(
		viewports: readonly Viewport[],
		options: { readonly javaScriptEnabled: boolean },
		load: (
			context: BrowserContext,
			page: Page,
			block: (note: string) => void,
		) => Promise<void>,
	): Promise<RenderResult> {
		const blocked = new Set<string>();
		const block = (note: string) => {
			if (blocked.size < MAX_BLOCKED) blocked.add(note.slice(0, MAX_NOTE));
		};
		const captures: Capture[] = [];
		for (const viewport of viewports) {
			const context = await this.browser.newContext({
				viewport,
				deviceScaleFactor: 1,
				javaScriptEnabled: options.javaScriptEnabled,
				serviceWorkers: "block",
				acceptDownloads: false,
			});
			try {
				context.setDefaultTimeout(this.timeout);
				const page = await context.newPage();
				await load(context, page, block);
				captures.push(await shoot(context, page, viewport));
			} finally {
				await context.close();
			}
		}
		return { captures, blocked: [...blocked] };
	}

	async close(): Promise<void> {
		await this.browser.close();
	}
}

const SETTLE_MS = 3_000;

async function shoot(
	context: BrowserContext,
	page: Page,
	viewport: Viewport,
): Promise<Capture> {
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

function originOf(url: string): string {
	try {
		return new URL(url).origin;
	} catch {
		return "invalid";
	}
}

function firstLine(error: unknown): string {
	const text = error instanceof Error ? error.message : String(error);
	return (text.trim().split("\n")[0] ?? "").slice(0, MAX_NOTE);
}
