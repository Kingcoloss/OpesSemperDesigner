import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const IMPORT = /(?:import|export)[^"']*?from\s*["']([^"']+)["']/g;

/** Every module reachable from `entry`, following relative imports. */
function reachable(entry: string): Map<string, string[]> {
	const seen = new Map<string, string[]>();
	const stack = [entry];
	while (stack.length > 0) {
		const file = stack.pop() as string;
		if (seen.has(file)) continue;
		const specs = [...readFileSync(file, "utf8").matchAll(IMPORT)].map(
			(m) => m[1] ?? "",
		);
		seen.set(file, specs);
		for (const spec of specs)
			if (spec.startsWith(".")) stack.push(resolve(dirname(file), spec));
	}
	return seen;
}

test("the scanner entry point imports only its own modules and node: built-ins (ADR-0004)", () => {
	const graph = reachable(
		resolve(import.meta.dir, "../../src/infrastructure/cli/scan-main.ts"),
	);
	expect(graph.size).toBeGreaterThan(10);
	for (const [file, specs] of graph) {
		for (const spec of specs) {
			if (!spec.startsWith(".") && !spec.startsWith("node:")) {
				throw new Error(`${file} imports package "${spec}"`);
			}
		}
	}
});
