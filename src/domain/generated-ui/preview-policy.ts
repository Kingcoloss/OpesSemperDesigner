/**
 * Content Security Policy for showing generated UI (instructions A4.19; OWASP ASVS 5.0.0 3.4.3). It is the
 * second layer behind the allowlist sanitizer: even if markup slipped through, no script runs, nothing is
 * fetched from the network, no form is submitted and the page cannot be framed. Inline CSS stays allowed,
 * because a design preview needs it; CSS cannot load anything because every fetch directive is closed.
 */
const DIRECTIVES: readonly (readonly [string, string])[] = [
	["default-src", "'none'"],
	["script-src", "'none'"],
	["style-src", "'unsafe-inline'"],
	["img-src", "data:"],
	["font-src", "data:"],
	["connect-src", "'none'"],
	["media-src", "'none'"],
	["object-src", "'none'"],
	["frame-src", "'none'"],
	["child-src", "'none'"],
	["worker-src", "'none'"],
	["manifest-src", "'none'"],
	["form-action", "'none'"],
	["base-uri", "'none'"],
];

/** Policy for a `<meta http-equiv>` element. */
export const PREVIEW_CSP = DIRECTIVES.map(
	([name, value]) => `${name} ${value}`,
).join("; ");

/** Policy for the HTTP response header; `frame-ancestors` and `sandbox` only work there. */
export const PREVIEW_CSP_HEADER = `${PREVIEW_CSP}; frame-ancestors 'none'; sandbox`;

/** Wraps sanitized body markup in a document whose first head element after the charset is the CSP. */
export function previewDocument(sanitizedBody: string): string {
	return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${PREVIEW_CSP}"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Generated UI preview</title></head><body>${sanitizedBody}</body></html>`;
}
