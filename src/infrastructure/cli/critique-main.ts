#!/usr/bin/env node
import { runCritiqueCli } from "./critique-cli.ts";

process.exitCode = await runCritiqueCli(process.argv.slice(2), {
	stdout: (text) => process.stdout.write(`${text}\n`),
	stderr: (text) => process.stderr.write(`${text}\n`),
	cwd: process.cwd(),
	env: process.env,
});
