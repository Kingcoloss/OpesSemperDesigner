/**
 * Claude Code `PostToolUse` hook protocol (https://code.claude.com/docs/en/hooks-reference): the event arrives
 * as JSON on stdin; printing `{"decision":"block","reason":...}` with exit 0 shows the reason to Claude after the
 * edit. Other agents' hook formats get their own adapter in M6. The input is validated before use.
 */
export interface PostEditEvent {
	readonly filePath: string;
	readonly cwd: string | undefined;
}

export type HookInput =
	| { readonly kind: "edit"; readonly event: PostEditEvent }
	| { readonly kind: "ignored" }
	| { readonly kind: "invalid"; readonly message: string };

export const MAX_HOOK_INPUT_BYTES = 1024 * 1024;
const MAX_PATH_LENGTH = 4096;

export function parsePostToolUse(input: string): HookInput {
	if (new TextEncoder().encode(input).length > MAX_HOOK_INPUT_BYTES) {
		return { kind: "invalid", message: "hook input is larger than 1 MiB" };
	}
	let value: unknown;
	try {
		value = JSON.parse(input);
	} catch {
		return { kind: "invalid", message: "hook input is not JSON" };
	}
	if (!isRecord(value))
		return { kind: "invalid", message: "hook input is not a JSON object" };
	if (
		value.hook_event_name !== undefined &&
		value.hook_event_name !== "PostToolUse"
	) {
		return { kind: "ignored" };
	}
	const toolInput = value.tool_input;
	const filePath = isRecord(toolInput) ? toolInput.file_path : undefined;
	if (filePath === undefined) return { kind: "ignored" };
	if (
		typeof filePath !== "string" ||
		filePath.length === 0 ||
		filePath.length > MAX_PATH_LENGTH ||
		filePath.includes("\0")
	) {
		return {
			kind: "invalid",
			message: "tool_input.file_path is not a usable path",
		};
	}
	const cwd =
		typeof value.cwd === "string" &&
		value.cwd.length <= MAX_PATH_LENGTH &&
		!value.cwd.includes("\0")
			? value.cwd
			: undefined;
	return { kind: "edit", event: { filePath, cwd } };
}

/** Output that makes Claude Code show `reason` to the model after the edit. */
export function blockDecision(reason: string): string {
	return JSON.stringify({ decision: "block", reason });
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
