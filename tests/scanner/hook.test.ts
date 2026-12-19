import { afterAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parsePostToolUse } from "../../src/adapters/hooks/claude-code.ts";
import { runScanCli } from "../../src/infrastructure/cli/scan-cli.ts";

const project = mkdtempSync(join(tmpdir(), "opessemper-hook-"));
mkdirSync(join(project, "src"));
writeFileSync(
	join(project, "src/Row.tsx"),
	"export const Row = () => <div onClick={go}>Row</div>;\n",
);
writeFileSync(
	join(project, "src/Other.tsx"),
	"export const O = () => <span onClick={go}>O</span>;\n",
);
writeFileSync(
	join(project, "src/Clean.tsx"),
	'export const C = () => <button type="button">C</button>;\n',
);
writeFileSync(
	join(project, "src/global.css"),
	":focus-visible { outline: 2px solid #1a4fd6; }\n",
);
writeFileSync(
	join(project, "src/Input.tsx"),
	'export const I = () => <input className="outline-none" />;\n',
);
afterAll(() => rmSync(project, { recursive: true, force: true }));

function hook(event: unknown, env: Record<string, string> = {}) {
	const out: string[] = [];
	const err: string[] = [];
	const code = runScanCli(["hook"], {
		stdout: (t) => out.push(t),
		stderr: (t) => err.push(t),
		cwd: "/",
		env,
		readStdin: () =>
			typeof event === "string" ? event : JSON.stringify(event),
	});
	return { code, out: out.join("\n"), err: err.join("\n") };
}

const edit = (filePath: string) => ({
	hook_event_name: "PostToolUse",
	tool_name: "Edit",
	cwd: project,
	tool_input: { file_path: filePath },
});

describe("Claude Code PostToolUse hook", () => {
	test("blocks with the edited file's findings only", () => {
		const result = hook(edit(join(project, "src/Row.tsx")));
		expect(result.code).toBe(0);
		const decision = JSON.parse(result.out);
		expect(decision.decision).toBe("block");
		expect(decision.reason).toContain("src/Row.tsx");
		expect(decision.reason).toContain("FLR-03");
		expect(decision.reason).not.toContain("Other.tsx");
	});

	test("uses the whole project, so a global focus style in another file counts", () => {
		expect(hook(edit("src/Input.tsx")).out).toBe("");
	});

	test("prints nothing for a clean file, an unsupported file or a path outside the project", () => {
		expect(hook(edit("src/Clean.tsx")).out).toBe("");
		expect(hook(edit("README.md")).out).toBe("");
		expect(hook(edit("/etc/passwd")).out).toBe("");
		expect(hook(edit("../outside.tsx")).out).toBe("");
	});

	test("CLAUDE_PROJECT_DIR wins over the event cwd", () => {
		const result = hook(
			{ ...edit("src/Row.tsx"), cwd: "/" },
			{ CLAUDE_PROJECT_DIR: project },
		);
		expect(JSON.parse(result.out).decision).toBe("block");
	});

	test("unusable input exits 1 with a message; other events are ignored", () => {
		expect(hook("{not json").code).toBe(1);
		expect(hook({ tool_input: { file_path: 7 } }).code).toBe(1);
		expect(
			hook({
				hook_event_name: "PreToolUse",
				tool_input: { file_path: "a.tsx" },
			}),
		).toEqual({
			code: 0,
			out: "",
			err: "",
		});
	});
});

describe("parsePostToolUse", () => {
	test("accepts an edit event and validates the path", () => {
		expect(parsePostToolUse(JSON.stringify(edit("/p/a.tsx")))).toEqual({
			kind: "edit",
			event: { filePath: "/p/a.tsx", cwd: project },
		});
		expect(
			parsePostToolUse(
				JSON.stringify({ tool_input: { file_path: "a\u0000b" } }),
			).kind,
		).toBe("invalid");
		expect(
			parsePostToolUse(JSON.stringify({ tool_input: { command: "ls" } })).kind,
		).toBe("ignored");
		expect(parsePostToolUse("[]").kind).toBe("invalid");
		expect(parsePostToolUse("x".repeat(1024 * 1024 + 1)).kind).toBe("invalid");
	});
});
