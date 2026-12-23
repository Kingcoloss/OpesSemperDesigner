/** Identity written into scan reports. `version` must match package.json (tests/scanner/reporters.test.ts). */
export const SCANNER_TOOL = {
	name: "opessemper-scan",
	version: "0.0.1",
	informationUri: "https://github.com/Kingcoloss/OpesSemperDesigner",
	rulesUri:
		"https://github.com/Kingcoloss/OpesSemperDesigner/blob/main/docs/scanner.md",
} as const;

/** Identity written into visual reports. `version` must match package.json (tests/visual/visual-cli.test.ts). */
export const VISUAL_TOOL = {
	name: "opessemper-visual",
	version: "0.0.1",
} as const;

/** Identity written into critique records. `version` must match package.json (tests/critique/cli.test.ts). */
export const CRITIQUE_TOOL = {
	name: "opessemper-critique",
	version: "0.0.1",
} as const;
