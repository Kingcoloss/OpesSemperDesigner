import type { Finding } from "../../domain/finding.ts";
import {
	sidewaysScrollFindings,
	VIEWPORTS,
	type Viewport,
} from "../../domain/visual/render-check.ts";
import type { RemovedItem } from "../ports/html-sanitizer.ts";
import type { ModelResult } from "../ports/model-provider.ts";
import type { BrowserLauncher, Capture } from "../ports/visual-browser.ts";
import { prepareGeneratedUi } from "./prepare-generated-ui.ts";

export type VisualReport =
	| {
			readonly verification: "complete";
			readonly browser: string;
			readonly sanitizer: string;
			readonly removed: readonly RemovedItem[];
			readonly captures: readonly Capture[];
			readonly blocked: readonly string[];
			readonly findings: readonly Finding[];
			/** True when no finding was raised; a person or reviewer still has to look at the screenshots. */
			readonly pass: boolean;
	  }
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
export async function verifyVisual(
	result: ModelResult,
	launcher: BrowserLauncher,
	viewports: readonly Viewport[] = VIEWPORTS,
): Promise<VisualReport> {
	const launch = await launcher.launch().catch((error: unknown) => ({
		ok: false as const,
		reason: `The browser did not start: ${messageOf(error)}`,
	}));
	if (!launch.ok) return incomplete(launch.reason);
	const { browser } = launch;
	try {
		const prepared = await prepareGeneratedUi(result, browser.sanitizer);
		if (!prepared.ok) return incomplete(prepared.error.message);
		const rendered = await browser.render(
			{ document: prepared.document, csp: prepared.csp },
			viewports,
		);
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
			sanitizer: prepared.sanitizer,
			removed: prepared.removed,
			captures: rendered.captures,
			blocked: rendered.blocked,
			findings,
			pass: findings.length === 0,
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
