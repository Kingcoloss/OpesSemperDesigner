import type { ModelError, ModelResult } from "../ports/model-provider.ts";
import type {
	JsonSchema,
	SchemaIssue,
	SchemaValidator,
} from "../ports/schema-validator.ts";

export type ParsedOutput<T> =
	| { readonly ok: true; readonly value: T }
	| {
			readonly ok: false;
			readonly error: ModelError;
			readonly issues?: readonly SchemaIssue[];
	  };

/** Default cap on model output read as JSON (instructions A4.22). */
export const MAX_OUTPUT_BYTES = 256 * 1024;

/**
 * The gate between model output and anything that uses it (OWASP LLM05, A4.19, A4.23).
 * Fails closed: the whole reply must be one JSON value that matches `schema`. No repair, no
 * fence stripping, no partial acceptance. `T` must describe exactly what `schema` accepts.
 */
export function parseModelOutput<T>(
	result: ModelResult,
	schema: JsonSchema,
	validator: SchemaValidator,
	maxBytes: number = MAX_OUTPUT_BYTES,
): ParsedOutput<T> {
	if (!result.ok) return { ok: false, error: result.error };
	if (new TextEncoder().encode(result.text).length > maxBytes) {
		return malformed(`Model output is larger than ${maxBytes} bytes.`);
	}
	let value: unknown;
	try {
		value = JSON.parse(result.text);
	} catch {
		return malformed("Model output is not valid JSON.");
	}
	const validation = validator.validate(schema, value);
	if (!validation.ok) {
		return {
			...malformed("Model output does not match the expected schema."),
			issues: validation.issues,
		};
	}
	return { ok: true, value: value as T };
}

function malformed(message: string): { ok: false; error: ModelError } {
	return {
		ok: false,
		error: { kind: "malformed_response", message, retryable: false },
	};
}
