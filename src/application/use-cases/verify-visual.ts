import type { Finding } from "../../domain/finding.ts";
import type { LocalUrl } from "../../domain/visual/local-url.ts";
import {
	sidewaysScrollFindings,
	VIEWPORTS,
	type Viewport,
} from "../../domain/visual/render-check.ts";
import type { RemovedItem } from "../ports/html-sanitizer.ts";
import type { ModelResult } from "../ports/model-provider.ts";
import type {
	BrowserLauncher,
	Capture,
	RenderResult,
	VisualBrowser,
} from "../ports/visual-browser.ts";
import { prepareGeneratedUi } from "./prepare-generated-ui.ts";

interface Captured {
	readonly verification: "complete";
	readonly browser: string;
	readonly captures: readonly Capture[];
	readonly blocked: readonly string[];
	readonly findings: readonly Finding[];
	/** True when no finding was raised; a person or reviewer still has to look at the screenshots. */
	readonly pass: boolean;
}

/** Where the page came from. */
export type VisualSource =
	| {
			/** Generated HTML: sanitized, scripts off (ADR-0006). */
			readonly mode: "html";
			readonly sanitizer: string;
			readonly removed: readonly RemovedItem[];
	  }
	| {
			/** A running dev server on this machine: scripts on, its own origin only (ADR-0007). */
			readonly mode: "url";
			readonly url: string;
	  };

export type VisualReport =
	| (Captured & VisualSource)
	| {
			readonly verification: "incomplete";
			readonly reason: string;
			readonly pass: false;
	  };

/**
 * Renders generated UI at every viewport (instructions B5.4). The markup goes through prepareGeneratedUi with the
 * browser's own sanitizer, so raw model output never reaches the renderer (ADR-0005, ADR-0006). Anything short of
 * a screenshot at every width is reported as "incomplete" and never as a pass.
 */
export function verifyVisual(
	result: ModelResult,
	launcher: BrowserLauncher,
	viewports: readonly Viewport[] = VIEWPORTS,
): Promise<VisualReport> {
	return withBrowser(launcher, viewports, async (browser) => {
		const prepared = await prepareGeneratedUi(result, browser.sanitizer);
		if (!prepared.ok) return prepared.error.message;
		const rendered = await browser.render(
			{ document: prepared.document, csp: prepared.csp },
			viewports,
		);
		return {
			rendered,
			source: {
				mode: "html",
				sanitizer: prepared.sanitizer,
				removed: prepared.removed,
			},
		};
	});
}

/** Renders a running dev server on this machine at every viewport (ADR-0007), with the same never-a-silent-pass rule. */
export function verifyVisualUrl(
	target: LocalUrl,
	launcher: BrowserLauncher,
	viewports: readonly Viewport[] = VIEWPORTS,
): Promise<VisualReport> {
	return withBrowser(launcher, viewports, async (browser) => ({
		rendered: await browser.renderUrl(target, viewports),
		source: { mode: "url", url: target.href },
	}));
}

/** Starts the browser, runs `work` (a string result stops as incomplete), checks every width, always closes. */
async function withBrowser(
	launcher: BrowserLauncher,
	viewports: readonly Viewport[],
	work: (
		browser: VisualBrowser,
	) => Promise<string | { rendered: RenderResult; source: VisualSource }>,
): Promise<VisualReport> {
	const launch = await launcher.launch().catch((error: unknown) => ({
		ok: false as const,
		reason: `The browser did not start: ${messageOf(error)}`,
	}));
	if (!launch.ok) return incomplete(launch.reason);
	const { browser } = launch;
	try {
		const outcome = await work(browser);
		if (typeof outcome === "string") return incomplete(outcome);
		const { rendered, source } = outcome;
		const missing = viewports.filter(
			(v) => !rendered.captures.some((c) => c.viewport.width === v.width),
		);
		if (missing.length > 0) {
			return incomplete(
				`No screenshot at ${missing.map((v) => `${v.width} px`).join(", ")}.`,
			);
		}
		const findings = sidewaysScrollFindings(rendered.captures);
		return {
			verification: "complete",
			browser: browser.id,
			captures: rendered.captures,
			blocked: rendered.blocked,
			findings,
			pass: findings.length === 0,
			...source,
		};
	} catch (error) {
		return incomplete(`Rendering failed: ${messageOf(error)}`);
	} finally {
		await browser.close().catch(() => undefined);
	}
}

function incomplete(reason: string): VisualReport {
	return { verification: "incomplete", reason, pass: false };
}

function messageOf(error: unknown): string {
	const text = error instanceof Error ? error.message : String(error);
	return (text.split("\n")[0] ?? "").slice(0, 300);
}
