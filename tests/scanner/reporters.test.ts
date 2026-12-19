import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import AjvDraft04 from "ajv-draft-04";
import { toSarif } from "../../src/adapters/reporters/sarif.ts";
import { toScanJson } from "../../src/adapters/reporters/scan-json.ts";
import { formatScanText } from "../../src/adapters/reporters/scan-text.ts";
import { SCANNER_TOOL } from "../../src/adapters/reporters/tool.ts";
import { scanSources } from "../../src/application/use-cases/scan-sources.ts";

const ROOT = resolve(import.meta.dir, "../..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");
const fixture = (rel: string) => ({
	path: rel,
	text: read(`tests/fixtures/scanner/${rel}`),
});

const report = scanSources(
	[
		fixture("FLR-02/fail.css"),
		fixture("ignore/recorded.tsx"),
		fixture("CMP-11/fail.tsx"),
	],
	{
		threshold: "P1",
		skipped: [{ path: "big.css", reason: "larger than 1 MiB" }],
	},
);

describe("SARIF 2.1.0", () => {
	const schemaText = read("tests/fixtures/sarif/sarif-schema-2.1.0.json");
	const sarif = toSarif(report) as {
		runs: {
			results: {
				ruleId: string;
				suppressions?: unknown[];
				locations: {
					physicalLocation: { artifactLocation: { uri: string } };
				}[];
			}[];
		}[];
	};

	test("the vendored schema is the pinned OASIS file", () => {
		expect(createHash("sha256").update(schemaText).digest("hex")).toBe(
			"c3b4bb2d6093897483348925aaa73af03b3e3f4bd4ca38cef26dcb4212a2682e",
		);
	});

	test("validates against the OASIS SARIF 2.1.0 schema", () => {
		const ajv = new AjvDraft04({
			allErrors: true,
			strict: false,
			validateFormats: false,
		});
		const validate = ajv.compile(JSON.parse(schemaText));
		const valid = validate(JSON.parse(JSON.stringify(sarif)));
		expect(validate.errors ?? []).toEqual([]);
		expect(valid).toBe(true);
	});

	test("suppressed findings are results with an in-source justification", () => {
		const results = sarif.runs[0]?.results ?? [];
		const suppressed = results.filter((r) => r.suppressions);
		expect(suppressed).toHaveLength(report.suppressed.length);
		expect(results).toHaveLength(
			report.findings.length + report.suppressed.length,
		);
	});

	test("paths are relative URIs with each segment encoded", () => {
		const odd = scanSources(
			[{ path: "src/my app/#1.css", text: "a:focus{outline:none}" }],
			{
				threshold: "P1",
			},
		);
		const run = (toSarif(odd) as typeof sarif).runs[0];
		expect(
			run?.results[0]?.locations[0]?.physicalLocation.artifactLocation.uri,
		).toBe("src/my%20app/%231.css");
	});
});

describe("JSON report", () => {
	test("validates against schemas/scan-report.v1.schema.json", () => {
		const ajv = new Ajv2020({ allErrors: true, strict: true });
		const validate = ajv.compile(
			JSON.parse(read("schemas/scan-report.v1.schema.json")),
		);
		expect(validate(toScanJson(report))).toBe(true);
		expect(validate.errors ?? []).toEqual([]);
	});

	test("the schema rejects an unknown field", () => {
		const ajv = new Ajv2020({ strict: true });
		const validate = ajv.compile(
			JSON.parse(read("schemas/scan-report.v1.schema.json")),
		);
		const json = toScanJson(report) as { findings: Record<string, unknown>[] };
		const first = json.findings[0];
		if (first) first.extra = 1;
		expect(validate(json)).toBe(false);
	});
});

describe("text report", () => {
	test("ends with a verdict that counts suppressed and skipped files", () => {
		const text = formatScanText(report);
		expect(text).toContain("FLR-02/fail.css:3:2  P0 FLR-02");
		expect(text).toContain("skipped big.css: larger than 1 MiB");
		expect(text.split("\n").at(-1)).toBe(
			"FAIL (threshold P1): 3 files scanned; P0 4, P1 0, P2 3, P3 0; 2 suppressed by ignore comments; 1 skipped.",
		);
	});

	test("nothing scanned is never reported as a pass", () => {
		const empty = scanSources([], { threshold: "P1" });
		expect(formatScanText(empty)).toStartWith("NOTHING SCANNED");
	});
});

test("tool version matches package.json", () => {
	expect(SCANNER_TOOL.version).toBe(JSON.parse(read("package.json")).version);
});
