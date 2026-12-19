#!/usr/bin/env node
import { runDesignContractCli } from "./design-contract-cli.ts";

process.exitCode = runDesignContractCli(process.argv.slice(2), {
	stdout: (text) => process.stdout.write(`${text}\n`),
	stderr: (text) => process.stderr.write(`${text}\n`),
});
