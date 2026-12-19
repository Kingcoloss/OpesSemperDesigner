import { describe, expect, test } from "bun:test";
import { JSDOM } from "jsdom";
import { DomPurifySanitizer } from "../../src/adapters/sanitizer/dompurify-sanitizer.ts";
import type { HtmlSanitizer } from "../../src/application/ports/html-sanitizer.ts";
import type { ModelResult } from "../../src/application/ports/model-provider.ts";
import {
	type PreparedUi,
	prepareGeneratedUi,
} from "../../src/application/use-cases/prepare-generated-ui.ts";
import {
	PREVIEW_CSP,
	PREVIEW_CSP_HEADER,
} from "../../src/domain/generated-ui/preview-policy.ts";

const ok = (text: string): ModelResult => ({
	ok: true,
	text,
	model: "recorded",
	usage: { inputTokens: 1, outputTokens: 1 },
});
const sanitizer = new DomPurifySanitizer(
	new JSDOM("").window as unknown as ConstructorParameters<
		typeof DomPurifySanitizer
	>[0],
);

describe("prepareGeneratedUi", () => {
	test("returns a sanitized document with the CSP first in <head>", async () => {
		const result = await prepareGeneratedUi(
			ok('<p onclick="x()">Hi</p><script>x()</script>'),
			sanitizer,
		);
		if (!result.ok) throw new Error(result.error.message);
		expect(result.document).not.toContain("onclick");
		expect(result.document).not.toContain("<script");
		const head = new JSDOM(result.document).window.document.head;
		expect(head.children[0]?.getAttribute("charset")).toBe("utf-8");
		expect(head.children[1]?.getAttribute("http-equiv")).toBe(
			"Content-Security-Policy",
		);
		expect(head.children[1]?.getAttribute("content")).toBe(PREVIEW_CSP);
		expect(result.csp).toBe(PREVIEW_CSP_HEADER);
		expect(result.sanitizer).toBe("dompurify@3.5.1");
		expect(result.removed.map((r) => r.name)).toEqual(
			expect.arrayContaining(["onclick", "script"]),
		);
	});

	test("the policy blocks script, plugins, base and network (ASVS 5.0.0 3.4.3)", () => {
		for (const directive of [
			"default-src 'none'",
			"script-src 'none'",
			"object-src 'none'",
			"base-uri 'none'",
			"form-action 'none'",
			"connect-src 'none'",
		]) {
			expect(PREVIEW_CSP).toContain(directive);
		}
		expect(PREVIEW_CSP_HEADER).toEndWith("frame-ancestors 'none'; sandbox");
		expect(PREVIEW_CSP).not.toContain("frame-ancestors");
	});

	test("fails closed: oversized output, a throwing sanitizer, a provider error", async () => {
		const big = await prepareGeneratedUi(ok("x".repeat(11)), sanitizer, 10);
		expect(big.ok).toBe(false);
		const broken: HtmlSanitizer = {
			id: "broken",
			sanitize: () => {
				throw new Error("boom");
			},
		};
		const sanitizerFailed: PreparedUi = {
			ok: false,
			error: {
				kind: "malformed_response",
				message: "The sanitizer failed, so nothing is rendered.",
				retryable: false,
			},
		};
		expect(await prepareGeneratedUi(ok("<p>x</p>"), broken)).toEqual(
			sanitizerFailed,
		);
		// A browser-side sanitizer is asynchronous (ADR-0006): a rejected promise fails closed too.
		const rejecting: HtmlSanitizer = {
			id: "rejecting",
			sanitize: () => Promise.reject(new Error("browser closed")),
		};
		expect(await prepareGeneratedUi(ok("<p>x</p>"), rejecting)).toEqual(
			sanitizerFailed,
		);
		const error = { kind: "timeout", message: "t", retryable: true } as const;
		expect(await prepareGeneratedUi({ ok: false, error }, sanitizer)).toEqual({
			ok: false,
			error,
		});
	});
});
