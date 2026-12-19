/**
 * The single port every AI provider adapter implements (instructions A2.9, A4.23).
 * Adapters live in src/adapters/providers/ and translate to and from this schema;
 * nothing in domain/ or application/ knows a vendor SDK.
 */
export interface ModelRequest {
	readonly system: string;
	readonly messages: readonly ModelMessage[];
	readonly maxOutputTokens: number;
	readonly timeoutMs: number;
	readonly correlationId: string;
}

export interface ModelMessage {
	readonly role: "user" | "assistant";
	readonly content: string;
}

export interface ModelUsage {
	readonly inputTokens: number;
	readonly outputTokens: number;
}

export type ModelErrorKind =
	| "timeout"
	| "rate_limited"
	| "auth"
	| "invalid_request"
	| "malformed_response"
	| "provider_unavailable";

export interface ModelError {
	readonly kind: ModelErrorKind;
	readonly message: string;
	readonly retryable: boolean;
}

/** Output text is untrusted (LLM05): callers validate it before use. */
export type ModelResult =
	| {
			readonly ok: true;
			readonly text: string;
			readonly usage: ModelUsage;
			readonly model: string;
	  }
	| { readonly ok: false; readonly error: ModelError };

export interface ModelProvider {
	readonly id: string;
	complete(request: ModelRequest): Promise<ModelResult>;
}
