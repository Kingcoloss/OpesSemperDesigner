import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

const SRC = resolve(import.meta.dir, "../../src");
const LAYERS = ["domain", "application", "adapters", "infrastructure"] as const;
type Layer = (typeof LAYERS)[number];

/** Layers each layer may import from (Clean Architecture dependency rule). */
const ALLOWED: Record<Layer, readonly Layer[]> = {
	domain: ["domain"],
	application: ["application", "domain"],
	adapters: ["adapters", "application", "domain"],
	infrastructure: [...LAYERS],
};

function tsFiles(dir: string): string[] {
	return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) return tsFiles(path);
		return entry.name.endsWith(".ts") ? [path] : [];
	});
}

function layerOf(file: string): Layer | undefined {
	const top = relative(SRC, file).split(/[\\/]/)[0];
	return LAYERS.find((layer) => layer === top);
}

const IMPORT = /(?:import|export)[^"']*?from\s*["']([^"']+)["']/g;

describe("dependency rule", () => {
	for (const file of tsFiles(SRC)) {
		const layer = layerOf(file);
		if (!layer) continue;
		test(relative(SRC, file), () => {
			const source = readFileSync(file, "utf8");
			for (const [, spec] of source.matchAll(IMPORT)) {
				if (!spec?.startsWith(".")) {
					// Vendor packages belong in adapters or infrastructure only.
					expect(["domain", "application"]).not.toContain(layer);
					continue;
				}
				const target = layerOf(resolve(dirname(file), spec));
				if (target) expect(ALLOWED[layer]).toContain(target);
			}
		});
	}
});
