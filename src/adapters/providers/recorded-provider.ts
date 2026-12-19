import type {
	ModelProvider,
	ModelRequest,
	ModelResult,
} from "../../application/ports/model-provider.ts";

/**
 * Replays recorded results in order. Used by CI and the adapter contract tests
 * so no test calls a live provider (instructions A3.12).
 */
export class RecordedProvider implements ModelProvider {
	readonly id = "recorded";
	private readonly queue: ModelResult[];

	constructor(results: readonly ModelResult[]) {
		this.queue = [...results];
	}

	async complete(_request: ModelRequest): Promise<ModelResult> {
		return (
			this.queue.shift() ?? {
				ok: false,
				error: {
					kind: "provider_unavailable",
					message: "No recorded response left.",
					retryable: false,
				},
			}
		);
	}
}
