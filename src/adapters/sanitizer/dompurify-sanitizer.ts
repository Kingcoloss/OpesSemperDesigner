import createDOMPurify, {
	type Config,
	type DOMPurify,
	type WindowLike,
} from "dompurify";
import type {
	HtmlSanitizer,
	RemovedItem,
	SanitizedHtml,
} from "../../application/ports/html-sanitizer.ts";

/**
 * Allowlist for generated UI previews (ADR-0005). DOMPurify's HTML and SVG profiles (no MathML, no SVG
 * filters), so scripts, event-handler attributes, `foreignObject`, `iframe`, `object` and `embed` are dropped.
 * On top of the defaults: URLs only `http(s):`, `mailto:`, `tel:` or relative; no form targets, link targets,
 * pings or `srcset`. `<style>` and `style` attributes stay, because a design preview needs CSS; the preview
 * CSP closes every fetch directive, so CSS cannot load anything.
 */
export const PREVIEW_SANITIZER_CONFIG = {
	USE_PROFILES: { html: true, svg: true },
	ALLOWED_URI_REGEXP:
		/^(?:(?:https?|mailto|tel):|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i,
	FORBID_TAGS: ["template", "noscript", "base", "link", "meta"],
	FORBID_ATTR: ["action", "formaction", "target", "ping", "srcset"],
	FORCE_BODY: true,
	RETURN_TRUSTED_TYPE: false,
} as const satisfies Config;

/** DOMPurify needs a DOM: a browser window, or jsdom in Node and in tests. */
export class DomPurifySanitizer implements HtmlSanitizer {
	readonly id: string;
	private readonly purify: DOMPurify;

	constructor(window: WindowLike) {
		this.purify = createDOMPurify(window);
		if (!this.purify.isSupported) {
			throw new Error("DOMPurify is not supported by the given window.");
		}
		this.id = `dompurify@${this.purify.version}`;
	}

	sanitize(html: string): SanitizedHtml {
		const clean = this.purify.sanitize(html, PREVIEW_SANITIZER_CONFIG);
		const raw: RawRemoved[] = [];
		for (const item of this.purify.removed) {
			if ("element" in item && item.element) {
				raw.push({ element: item.element.nodeName });
			} else if ("attribute" in item && item.attribute) {
				raw.push({ attribute: item.attribute.name, from: item.from.nodeName });
			}
		}
		return { html: clean, removed: toRemovedItems(raw) };
	}
}

/** DOMPurify's `removed` list reduced to names, so it can cross from a browser page as plain data. */
export type RawRemoved =
	| { readonly element: string }
	| { readonly attribute: string; readonly from: string };

export function toRemovedItems(raw: readonly RawRemoved[]): RemovedItem[] {
	const removed: RemovedItem[] = [];
	for (const item of raw) {
		if ("element" in item) {
			const name = item.element.toLowerCase();
			// FORCE_BODY adds and then removes a <remove> placeholder of its own.
			if (name !== "remove" && name !== "#text")
				removed.push({ kind: "element", name });
		} else {
			removed.push({
				kind: "attribute",
				name: item.attribute.toLowerCase(),
				element: item.from.toLowerCase(),
			});
		}
	}
	return removed;
}
