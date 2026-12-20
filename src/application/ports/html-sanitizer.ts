/**
 * Allowlist HTML sanitizer for generated UI (instructions A4.19; OWASP ASVS 5.0.0 1.3.1, 1.3.4). The adapter
 * must use a well-known sanitizer library (ADR-0005). Output is body markup only; the caller wraps it in the
 * preview document that carries the CSP.
 */
export interface RemovedItem {
	readonly kind: "element" | "attribute";
	/** Lower-case element or attribute name. */
	readonly name: string;
	/** For an attribute: the element it was removed from. */
	readonly element?: string;
}

export interface SanitizedHtml {
	readonly html: string;
	readonly removed: readonly RemovedItem[];
}

export interface HtmlSanitizer {
	/** Library and version, e.g. `dompurify@3.5.1`, recorded with each preview. */
	readonly id: string;
	/** May be asynchronous when the sanitizer runs in a browser (ADR-0006). */
	sanitize(html: string): SanitizedHtml | Promise<SanitizedHtml>;
}
