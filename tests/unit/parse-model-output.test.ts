import { describe, expect, test } from "bun:test";
import { AjvSchemaValidator } from "../../src/adapters/validation/ajv-schema-validator.ts";
import type { ModelResult } from "../../src/application/ports/model-provider.ts";
import { parseModelOutput } from "../../src/application/use-cases/parse-model-output.ts";

const validator = new AjvSchemaValidator();
const SCORE = {
	$schema: "https://json-schema.org/draft/2020-12/schema",
	type: "object",
	additionalProperties: false,
	required: ["score"],
	properties: { score: { type: "integer", minimum: 0, maximum: 10 } },
} as const;

function reply(text: string): ModelResult {
	return {
		ok: true,
		text,
		usage: { inputTokens: 1, outputTokens: 1 },
		model: "recorded",
	};
}

describe("parseModelOutput (fail closed)", () => {
	test("accepts output that matches the schema", () => {
		expect(
			parseModelOutput<{ score: number }>(
				reply('{"score": 7}'),
				SCORE,
				validator,
			),
		).toEqual({
			ok: true,
			value: { score: 7 },
		});
	});

	test("passes provider errors through unchanged", () => {
		const error = {
			kind: "timeout",
			message: "slow",
			retryable: true,
		} as const;
		expect(parseModelOutput({ ok: false, error }, SCORE, validator)).toEqual({
			ok: false,
			error,
		});
	});

	test.each([
		["prose", "Sure! Here is the score: 7"],
		["fenced JSON", '```json\n{"score": 7}\n```'],
		["trailing text", '{"score": 7} hope that helps'],
	])("rejects %s", (_name, text) => {
		const result = parseModelOutput(reply(text), SCORE, validator);
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.error.kind).toBe("malformed_response");
	});

	test.each([
		[
			"extra keys",
			'{"score": 7, "html": "<script>alert(1)</script>"}',
			"/html",
		],
		["out-of-range values", '{"score": 11}', "/score"],
		["wrong types", '{"score": "7"}', "/score"],
		["missing fields", "{}", "/score"],
	])("rejects %s with the failing path", (_name, text, path) => {
		const result = parseModelOutput(reply(text), SCORE, validator);
		expect(result.ok).toBe(false);
		if (!result.ok) expect(result.issues?.map((i) => i.path)).toContain(path);
	});

	test("rejects output over the byte cap before parsing", () => {
		const result = parseModelOutput(
			reply(`{"score": 1, "pad": "${"x".repeat(100)}"}`),
			SCORE,
			validator,
			64,
		);
		expect(result.ok).toBe(false);
		if (!result.ok)
			expect(result.error.message).toContain("larger than 64 bytes");
	});
});
