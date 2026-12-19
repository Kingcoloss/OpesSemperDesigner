/** Identity written into scan reports. `version` must match package.json (tests/scanner/reporters.test.ts). */
export const SCANNER_TOOL = {
	name: "opessemper-scan",
	version: "0.0.1",
	informationUri: "https://github.com/Kingcoloss/OpesSemperDesigner",
	rulesUri:
		"https://github.com/Kingcoloss/OpesSemperDesigner/blob/main/docs/scanner.md",
} as const;
