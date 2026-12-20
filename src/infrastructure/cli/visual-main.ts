#!/usr/bin/env node
import { runVisualCli } from "./visual-cli.ts";

process.exitCode = await runVisualCli(process.argv.slice(2), {
	stdout: (text) => process.stdout.write(`${text}\n`),
	stderr: (text) => process.stderr.write(`${text}\n`),
	cwd: process.cwd(),
	env: process.env,
});
