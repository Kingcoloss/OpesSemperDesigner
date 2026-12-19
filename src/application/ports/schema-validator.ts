/**
 * Validates untrusted data (model output, DESIGN.md token trees, config) against a JSON Schema
 * 2020-12 document before it is used (instructions A4.19, A4.27; OWASP LLM05).
 */
export interface SchemaIssue {
	/** JSON Pointer to the failing value, "" for the root. */
	readonly path: string;
	readonly message: string;
}

export type SchemaValidation =
	| { readonly ok: true }
	| { readonly ok: false; readonly issues: readonly SchemaIssue[] };

export type JsonSchema = Readonly<Record<string, unknown>>;

export interface SchemaValidator {
	validate(schema: JsonSchema, value: unknown): SchemaValidation;
}
