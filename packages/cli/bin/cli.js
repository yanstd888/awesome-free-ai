#!/usr/bin/env node
import { runCli } from '../src/cli.js';

try {
  const output = await runCli(process.argv.slice(2));
  if (output) process.stdout.write(`${output}\n`);
} catch (error) {
  process.stderr.write(`error: ${error.message}\n`);
  process.exitCode = 1;
}
