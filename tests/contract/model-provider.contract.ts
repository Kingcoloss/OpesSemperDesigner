import { expect, test } from "bun:test";
import type {
	ModelProvider,
	ModelRequest,
} from "../../src/application/ports/model-provider.ts";

const request: ModelRequest = {
	system: "contract test",
	messages: [{ role: "user", content: "ping" }],
	maxOutputTokens: 16,
	timeoutMs: 1_000,
	correlationId: "contract-1",
};

/**
 * Shared contract every provider adapter must pass (instructions A4.23).
 * `makeProvider` must return an adapter primed with one success, then one malformed reply.
 */
export function runModelProviderContract(
	name: string,
	makeProvider: () => ModelProvider,
): void {
	test(`${name}: success result carries text, usage and model`, async () => {
		const result = await makeProvider().complete(request);
		expect(result.ok).toBe(true);
		if (!result.ok) return;
		expect(typeof result.text).toBe("string");
		expect(result.usage.inputTokens).toBeGreaterThanOrEqual(0);
		expect(result.usage.outputTokens).toBeGreaterThanOrEqual(0);
		expect(result.model.length).toBeGreaterThan(0);
	});

	test(`${name}: malformed reply fails closed`, async () => {
		const provider = makeProvider();
		await provider.complete(request);
		const result = await provider.complete(request);
		expect(result.ok).toBe(false);
		if (result.ok) return;
		expect(result.error.kind).toBe("malformed_response");
		expect(result.error.retryable).toBe(false);
	});
}
