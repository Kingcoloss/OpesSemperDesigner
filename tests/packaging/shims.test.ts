import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import { parse as parseYaml } from "yaml";
import {
	buildShims,
	parseCommands,
	readSources,
	skillDescription,
} from "../../scripts/generate-shims.ts";

const ROOT = resolve(import.meta.dir, "../..");
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");
const readJson = (path: string) =>
	JSON.parse(read(path)) as Record<string, unknown>;
const sources = readSources(ROOT);
const shims = buildShims(sources);
const COMMANDS = ["shape", "critique", "audit", "polish", "bolder", "quieter"];

const listFiles = (dir: string): string[] =>
	readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })
		.filter((entry) => entry.isFile())
		.map((entry) => join(entry.parentPath, entry.name).slice(ROOT.length + 1))
		.sort();

function frontmatter(path: string): Record<string, unknown> {
	const block = /^---\n([\s\S]*?)\n---\n/.exec(read(path))?.[1];
	expect(block).toBeDefined();
	return parseYaml(block ?? "") as Record<string, unknown>;
}

describe("generated shims", () => {
	test("committed files equal the generator output (run `bun run shims`)", () => {
		for (const [path, content] of shims) {
			expect({ path, content: read(path) }).toEqual({ path, content });
		}
	});

	test("no hand-made or stale file sits in the generated folders", () => {
		for (const dir of ["commands", "shims"]) {
			const expected = [...shims.keys()]
				.filter((path) => path.startsWith(`${dir}/`))
				.sort();
			expect(listFiles(dir)).toEqual(expected);
		}
	});

	test("every command in the skill has a Claude and a Gemini shim", () => {
		expect(parseCommands(sources.commands).map((c) => c.name)).toEqual(
			COMMANDS,
		);
		for (const name of COMMANDS) {
			const claude = frontmatter(`shims/claude/commands/${name}.md`);
			expect(typeof claude.description).toBe("string");
			expect(read(`shims/claude/commands/${name}.md`)).toContain(
				`"## ${name}" section`,
			);
			expect(read(`shims/claude/commands/${name}.md`)).toContain("$ARGUMENTS");
			const gemini = Bun.TOML.parse(read(`commands/${name}.toml`)) as Record<
				string,
				string
			>;
			expect(gemini.description).toBe(claude.description as string);
			expect(gemini.prompt).toContain(`"## ${name}" section`);
			expect(gemini.prompt).toContain("{{args}}");
		}
	});

	test("a command without a section, or a missing table, stops the generator", () => {
		expect(() => parseCommands("| ghost | never |\n## other\n")).toThrow(
			'no "## ghost" section',
		);
		expect(() => parseCommands("# Commands\n")).toThrow("no command table");
		expect(() => skillDescription("---\nname: x\n---\n")).toThrow(
			"no description",
		);
	});

	// ADR-0002: shims point to the skill and never copy its rules.
	test("no shim copies rule text from the skill", () => {
		const rules = sources.skill
			.split("\n")
			.filter((line) => line.startsWith("- ") && line.length > 60);
		expect(rules.length).toBeGreaterThan(10);
		for (const content of shims.values()) {
			for (const rule of rules) expect(content).not.toContain(rule.slice(2));
		}
	});
});

describe("manifests", () => {
	const pkg = readJson("package.json");

	test("plugin.json matches the Agent Plugins 1.0.0 schema", () => {
		const validate = new Ajv2020({ strict: false }).compile(
			readJson("tests/fixtures/agent-plugins/plugin-1.0.0.schema.json"),
		);
		validate(readJson("plugin.json"));
		expect(validate.errors).toBeNull();
	});

	test("name and version are the same everywhere", () => {
		for (const path of [
			"plugin.json",
			".claude-plugin/plugin.json",
			"gemini-extension.json",
		]) {
			const manifest = readJson(path);
			expect([path, manifest.name, manifest.version]).toEqual([
				path,
				pkg.name,
				pkg.version,
			]);
		}
	});

	test("Claude reads its commands from the generated folder", () => {
		expect(readJson(".claude-plugin/plugin.json").commands).toBe(
			"./shims/claude/commands/",
		);
		// One format per folder: Antigravity converts everything in commands/.
		expect(listFiles("commands").filter((p) => !p.endsWith(".toml"))).toEqual(
			[],
		);
	});

	test("the marketplace lists this repository root as the plugin", () => {
		const marketplace = readJson(".claude-plugin/marketplace.json") as {
			plugins: { name: string; source: string }[];
		};
		expect(marketplace.plugins.map((p) => [p.name, p.source])).toEqual([
			[pkg.name as string, "./"],
		]);
		expect(existsSync(join(ROOT, "skills/anti-slop-design/SKILL.md"))).toBe(
			true,
		);
	});

	// Hosts auto-load these from a plugin root; installing the plugin must not start code on its own.
	test("the plugin root ships no hooks, MCP servers or executables", () => {
		for (const path of [
			"hooks",
			"hooks.json",
			"mcp.json",
			".mcp.json",
			"mcp_config.json",
			"bin",
		]) {
			expect([path, existsSync(join(ROOT, path))]).toEqual([path, false]);
		}
	});
});

describe("project rule files", () => {
	const description = skillDescription(sources.skill);

	test("Cursor and Devin rules carry the skill description", () => {
		const cursor = frontmatter(
			"shims/project/.cursor/rules/anti-slop-design.mdc",
		);
		expect(cursor).toEqual({ description, globs: null, alwaysApply: false });
		const devin = frontmatter("shims/project/.devin/rules/anti-slop-design.md");
		expect(devin).toEqual({ trigger: "model_decision", description });
	});

	test("every rule file names the skill, the commands and the install line", () => {
		for (const path of listFiles("shims/project").filter(
			(p) => !p.endsWith(".toml"),
		)) {
			const content = read(path);
			expect(content).toContain("`anti-slop-design` skill");
			expect(content).toContain(COMMANDS.join(", "));
			expect(content).toContain("npx skills add Kingcoloss/OpesSemperDesigner");
		}
	});
});
