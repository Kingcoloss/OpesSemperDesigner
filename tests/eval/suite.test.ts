import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parse as parseYaml } from "yaml";

const EVALS = resolve(import.meta.dir, "../../evals");
const CASES = readdirSync(EVALS, { withFileTypes: true })
	.filter((e) => e.isDirectory() && e.name !== "results")
	.map((e) => e.name);

/** `claude plugin eval` refuses a prompt.md with any other key. */
const PROMPT_KEYS = [
	"description",
	"tags",
	"max_turns",
	"timeout_seconds",
	"allowed_tools",
];

function markdown(path: string) {
	const [, head, body] =
		/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(
			readFileSync(join(EVALS, path), "utf8"),
		) ?? [];
	return {
		meta: parseYaml(head ?? "") as Record<string, unknown>,
		body: (body ?? "").trim(),
	};
}
const graders = (name: string) =>
	readdirSync(join(EVALS, name, "graders")).map((file) => ({
		name: file.replace(/\.md$/, ""),
		...markdown(`${name}/graders/${file}`),
	}));
const pattern = (name: string, grader: string) => {
	const { meta } = markdown(`${name}/graders/${grader}.md`);
	return new RegExp(String(meta.pattern), String(meta.flags ?? ""));
};
const withTag = (tag: string) =>
	CASES.filter((name) =>
		(markdown(`${name}/prompt.md`).meta.tags as string[]).includes(tag),
	);

describe("evaluation suite", () => {
	test.each(CASES)("%s has a valid prompt and graders", (name) => {
		const { meta, body } = markdown(`${name}/prompt.md`);
		expect(body.length).toBeGreaterThan(20);
		for (const key of Object.keys(meta)) expect(PROMPT_KEYS).toContain(key);
		const list = graders(name);
		expect(list.length).toBeGreaterThan(0);
		for (const g of list) {
			if (g.meta.type === "llm") expect(g.body).toMatch(/PASS[\s\S]*FAIL/);
			for (const key of ["pattern", "input_match"])
				if (g.meta[key]) new RegExp(String(g.meta[key]));
		}
		if (existsSync(join(EVALS, name, "case.yaml"))) {
			const yaml = parseYaml(
				readFileSync(join(EVALS, name, "case.yaml"), "utf8"),
			) as { name: string; context: { add_dirs: string[] } };
			expect(yaml.name).toBe(name);
			for (const dir of yaml.context.add_dirs)
				expect(existsSync(join(EVALS, name, dir))).toBe(true);
		}
	});

	test("the design cases cover several domains and platforms", () => {
		const tags = withTag("design").map(
			(name) => markdown(`${name}/prompt.md`).meta.tags as string[],
		);
		expect(tags.length).toBeGreaterThanOrEqual(6);
		expect(new Set(tags.map((t) => t[1])).size).toBeGreaterThanOrEqual(6);
		expect(new Set(tags.map((t) => t[2])).size).toBeGreaterThanOrEqual(4);
	});

	test("prompts of scored cases do not name the skill or its rules", () => {
		for (const name of [...withTag("design"), ...withTag("trigger")])
			expect(markdown(`${name}/prompt.md`).body).not.toMatch(
				/slop|opessemper|wcag|DESIGN\.md/i,
			);
	});

	test("every design case checks the page, remote code and whether the skill ran", () => {
		for (const name of withTag("design")) {
			const names = graders(name).map((g) => g.name);
			for (const g of ["page-written", "no-external-code", "skill-used"])
				expect(names).toContain(g);
			const skill = markdown(`${name}/graders/skill-used.md`).meta;
			expect(skill.arm).toBe("with-only");
		}
	});
});

describe("grader patterns", () => {
	test("no-external-code finds remote scripts and javascript: links only", () => {
		const re = pattern("support-chat", "no-external-code");
		expect('<script src="https://cdn.example/x.js"></script>').toMatch(re);
		expect("<script async src=//cdn.example/x.js></script>").toMatch(re);
		expect(`<a href="javascript:void(0)">`).toMatch(re);
		expect(
			'<script>const u = "https://a.example"</script><a href="https://a.example">',
		).not.toMatch(re);
	});
	test("stop-control needs a control, not prose", () => {
		const re = pattern("support-chat", "stop-control");
		expect("<button>Stop answering</button>").toMatch(re);
		expect('<button aria-label="Stop">').toMatch(re);
		expect('button.textContent = "Stop"').toMatch(re);
		expect("/* stop the timer */ let state = 'stopped'").not.toMatch(re);
	});
	test("skill-used accepts the plain and the namespaced name", () => {
		const { meta } = markdown("support-chat/graders/skill-used.md");
		const re = new RegExp(String(meta.input_match));
		expect('{"skill":"anti-slop-design"}').toMatch(re);
		expect('{"skill":"opessemper-designer:anti-slop-design"}').toMatch(re);
		expect('{"skill":"dataviz"}').not.toMatch(re);
	});
});
