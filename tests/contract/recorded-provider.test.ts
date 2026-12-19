import { RecordedProvider } from "../../src/adapters/providers/recorded-provider.ts";
import { runModelProviderContract } from "./model-provider.contract.ts";

runModelProviderContract(
	"RecordedProvider",
	() =>
		new RecordedProvider([
			{
				ok: true,
				text: "pong",
				usage: { inputTokens: 3, outputTokens: 1 },
				model: "recorded-model",
			},
			{
				ok: false,
				error: {
					kind: "malformed_response",
					message: "Recorded malformed reply.",
					retryable: false,
				},
			},
		]),
);
