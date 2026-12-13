#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { formatSarif, formatText, lintWorkspace } from '../src/linter.js';

const args = process.argv.slice(2);
let dir = '.';
let format = 'text';
let strict = false;

for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === '--help' || arg === '-h') {
    console.log(`Usage: agents-lint [dir] [options]

Options:
  --format <text|json|sarif>  Output format (default: text)
  --strict                    Exit 1 on warnings as well as errors
  -h, --help                  Show help
  -v, --version               Show version`);
    process.exit(0);
  }
  if (arg === '--version' || arg === '-v') {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    console.log(pkg.version);
    process.exit(0);
  }
  if (arg === '--strict') {
    strict = true;
  } else if (arg === '--format') {
    format = args[++i] || '';
  } else if (arg.startsWith('--format=')) {
    format = arg.slice(9);
  } else if (!arg.startsWith('-')) {
    dir = arg;
  } else {
    console.error(`Unknown option: ${arg}`);
    process.exit(2);
  }
}

if (!['text', 'json', 'sarif'].includes(format)) {
  console.error(`Invalid format "${format}". Expected text, json, or sarif.`);
  process.exit(2);
}

const result = lintWorkspace(dir);

if (format === 'sarif') {
  console.log(formatSarif(result));
} else if (format === 'json') {
  console.log(JSON.stringify(result, null, 2));
} else if (result.filesScanned === 0) {
  console.log('No agent config files found (e.g. AGENTS.md, CLAUDE.md, SKILL.md, mcp.json).');
} else {
  console.log(formatText(result));
}

const hasError = result.findings.some((f) => f.severity === 'error');
const hasWarning = result.findings.some((f) => f.severity === 'warning');
process.exit(hasError || (strict && hasWarning) ? 1 : 0);
