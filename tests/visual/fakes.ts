import type {
	HtmlSanitizer,
	SanitizedHtml,
} from "../../src/application/ports/html-sanitizer.ts";
import type {
	BrowserLauncher,
	Capture,
	RenderResult,
	VisualBrowser,
} from "../../src/application/ports/visual-browser.ts";
import type { Viewport } from "../../src/domain/visual/render-check.ts";

/** Smallest valid PNG header bytes; the fakes never decode them. */
export const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);

export interface FakeLog {
	rendered: { document: string; csp: string }[];
	urls: string[];
	closed: number;
}

/** A browser double: sanitizes by stripping <script> and measures each page as `contentWidth(viewport)`. */
export function fakeLauncher(
	options: {
		readonly launchFails?: string;
		readonly renderThrows?: string;
		readonly sanitizeThrows?: boolean;
		readonly skipWidth?: number;
		readonly contentWidth?: (v: Viewport) => number;
	} = {},
	log: FakeLog = { rendered: [], urls: [], closed: 0 },
): BrowserLauncher & { log: FakeLog } {
	const sanitizer: HtmlSanitizer = {
		id: "fake-sanitizer@1",
		sanitize(html: string): SanitizedHtml {
			if (options.sanitizeThrows) throw new Error("sanitizer down");
			return {
				html: html.replaceAll("<script>", "").replaceAll("</script>", ""),
				removed: html.includes("<script>")
					? [{ kind: "element", name: "script" }]
					: [],
			};
		},
	};
	const browser: VisualBrowser = {
		id: "fake-browser 1",
		sanitizer,
		async render(preview, viewports): Promise<RenderResult> {
			log.rendered.push(preview);
			return capture(viewports);
		},
		async renderUrl(target, viewports): Promise<RenderResult> {
			log.urls.push(target.href);
			return capture(viewports);
		},
		async close() {
			log.closed++;
		},
	};
	function capture(viewports: readonly Viewport[]): RenderResult {
		if (options.renderThrows) throw new Error(options.renderThrows);
		const captures: Capture[] = viewports
			.filter((v) => v.width !== options.skipWidth)
			.map((viewport) => ({
				viewport,
				contentWidth: options.contentWidth?.(viewport) ?? viewport.width,
				contentHeight: viewport.height,
				clipped: false,
				png: PNG,
			}));
		return { captures, blocked: [] };
	}
	return {
		log,
		async launch() {
			return options.launchFails
				? { ok: false, reason: options.launchFails }
				: { ok: true, browser };
		},
	};
}
