import {
	PREVIEW_CSP_HEADER,
	previewDocument,
} from "../../domain/generated-ui/preview-policy.ts";
import type { HtmlSanitizer, RemovedItem } from "../ports/html-sanitizer.ts";
import type { ModelError, ModelResult } from "../ports/model-provider.ts";
import { MAX_OUTPUT_BYTES } from "./parse-model-output.ts";

export type PreparedUi =
	| {
			readonly ok: true;
			/** Full HTML document: sanitized body plus a CSP meta element. */
			readonly document: string;
			/** Send as the `Content-Security-Policy` response header when the document is served. */
			readonly csp: string;
			readonly removed: readonly RemovedItem[];
			readonly sanitizer: string;
	  }
	| { readonly ok: false; readonly error: ModelError };

/**
 * The gate between generated UI markup and anything that renders it (OWASP LLM05; instructions A4.19).
 * Raw model output is never returned: it is size-capped, passed through the allowlist sanitizer and
 * wrapped in a document that carries the preview CSP. Fails closed when the sanitizer fails.
 */
export async function prepareGeneratedUi(
	result: ModelResult,
	sanitizer: HtmlSanitizer,
	maxBytes: number = MAX_OUTPUT_BYTES,
): Promise<PreparedUi> {
	if (!result.ok) return { ok: false, error: result.error };
	if (new TextEncoder().encode(result.text).length > maxBytes) {
		return failed(`Generated UI is larger than ${maxBytes} bytes.`);
	}
	let sanitized: Awaited<ReturnType<HtmlSanitizer["sanitize"]>>;
	try {
		sanitized = await sanitizer.sanitize(result.text);
	} catch {
		return failed("The sanitizer failed, so nothing is rendered.");
	}
	return {
		ok: true,
		document: previewDocument(sanitized.html),
		csp: PREVIEW_CSP_HEADER,
		removed: sanitized.removed,
		sanitizer: sanitizer.id,
	};
}

function failed(message: string): { ok: false; error: ModelError } {
	return {
		ok: false,
		error: { kind: "malformed_response", message, retryable: false },
	};
}
