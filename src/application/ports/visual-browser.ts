import type { LocalUrl } from "../../domain/visual/local-url.ts";
import type { Viewport } from "../../domain/visual/render-check.ts";
import type { HtmlSanitizer } from "./html-sanitizer.ts";

/** One full-page screenshot and the layout size the browser measured for it. */
export interface Capture {
	readonly viewport: Viewport;
	readonly contentWidth: number;
	readonly contentHeight: number;
	/** True when the page was taller than the capture limit and the screenshot was cut. */
	readonly clipped: boolean;
	readonly png: Uint8Array;
}

export interface RenderResult {
	readonly captures: readonly Capture[];
	/** Loads the preview refused (CSP or the network block), so the render may differ from the real page. */
	readonly blocked: readonly string[];
}

/**
 * A running browser that both sanitizes and renders generated UI (ADR-0006). `render` is only given documents
 * that came out of prepareGeneratedUi, through the verifyVisual use case.
 */
export interface VisualBrowser {
	/** Browser name and version, recorded with each report. */
	readonly id: string;
	readonly sanitizer: HtmlSanitizer;
	render(
		preview: { readonly document: string; readonly csp: string },
		viewports: readonly Viewport[],
	): Promise<RenderResult>;
	/**
	 * Renders a running dev server on this machine with scripts on (ADR-0007). Only `target.origin` may be loaded;
	 * every other request is refused and listed in `blocked`. Throws if the page ends up on another origin.
	 */
	renderUrl(
		target: LocalUrl,
		viewports: readonly Viewport[],
	): Promise<RenderResult>;
	close(): Promise<void>;
}

export type BrowserLaunch =
	| { readonly ok: true; readonly browser: VisualBrowser }
	| { readonly ok: false; readonly reason: string };

export interface BrowserLauncher {
	launch(): Promise<BrowserLaunch>;
}
