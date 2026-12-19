#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { runScanCli } from "./scan-cli.ts";

process.exitCode = runScanCli(process.argv.slice(2), {
	stdout: (text) => process.stdout.write(`${text}\n`),
	stderr: (text) => process.stderr.write(`${text}\n`),
	cwd: process.cwd(),
	env: process.env,
	readStdin: () => readFileSync(0, "utf8"),
});
