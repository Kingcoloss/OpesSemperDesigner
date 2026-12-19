import Ajv2020, {
	type ErrorObject,
	type ValidateFunction,
} from "ajv/dist/2020.js";
import type {
	JsonSchema,
	SchemaIssue,
	SchemaValidation,
	SchemaValidator,
} from "../../application/ports/schema-validator.ts";

/** Wrapper keywords whose own message only repeats what the branch errors already say. */
const WRAPPERS = new Set(["anyOf", "oneOf", "if", "propertyNames"]);
const MAX_ISSUES = 20;

/**
 * JSON Schema 2020-12 validator backed by Ajv: strict mode (except `strictRequired`, which forbids the
 * `if: { required: [...] }` discriminators used in the design-contract schema), all errors, compiled once per schema.
 */
export class AjvSchemaValidator implements SchemaValidator {
	private readonly ajv = new Ajv2020({
		allErrors: true,
		strict: true,
		strictRequired: false,
		verbose: true,
	});
	private readonly compiled = new WeakMap<JsonSchema, ValidateFunction>();

	validate(schema: JsonSchema, value: unknown): SchemaValidation {
		let validate = this.compiled.get(schema);
		if (!validate) {
			validate = this.ajv.compile(schema);
			this.compiled.set(schema, validate);
		}
		if (validate(value)) return { ok: true };
		return { ok: false, issues: toIssues(validate.errors ?? []) };
	}
}

/** One readable issue per path: branch messages joined with "or", wrapper noise dropped. */
function toIssues(errors: readonly ErrorObject[]): SchemaIssue[] {
	const byPath = new Map<string, Set<string>>();
	for (const error of errors) {
		if (WRAPPERS.has(error.keyword)) continue;
		const path = pathOf(error);
		const messages = byPath.get(path) ?? new Set<string>();
		messages.add(messageOf(error));
		byPath.set(path, messages);
	}
	return [...byPath]
		.slice(0, MAX_ISSUES)
		.map(([path, messages]) => ({ path, message: [...messages].join(" or ") }));
}

function pathOf(error: ErrorObject): string {
	if (error.keyword === "additionalProperties") {
		return `${error.instancePath}/${String(error.params.additionalProperty)}`;
	}
	if (error.keyword === "required") {
		return `${error.instancePath}/${String(error.params.missingProperty)}`;
	}
	return error.instancePath;
}

function messageOf(error: ErrorObject): string {
	const description = (
		error.parentSchema as { description?: unknown } | undefined
	)?.description;
	const key = (error as { propertyName?: string }).propertyName;
	if (key !== undefined) {
		return `has an invalid key "${key}"${typeof description === "string" ? `: use ${description}` : ""}`;
	}
	if (error.keyword === "pattern" && typeof description === "string")
		return `must be ${description}`;
	if (error.keyword === "additionalProperties")
		return "is not an allowed key here";
	if (error.keyword === "required") return "is required";
	return error.message ?? error.keyword;
}
