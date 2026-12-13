# AGENTS.md

Repository instructions for AI coding agents working on `agents-lint`.

## Architecture & Constraints

- **Zero-dependency Node.js ESM (`>=18`):** Use only Node built-in modules (`node:fs`, `node:path`, `node:os`, `node:test`, `node:assert/strict`). Do not add runtime or dev dependencies to `package.json`.
- **Core engine:** `src/linter.js` implements target discovery, rules (`AGT001`–`AGT003` for context quality, `SEC001`–`SEC003` for security), `formatText`, and `formatSarif`.
- **CLI entrypoint:** `bin/cli.js` parses flags (`--format`, `--strict`, `--help`, `--version`) and handles exit codes.
- **GitHub Action:** `action.yml` defines the composite action; `.github/workflows/ci.yml` runs the CI matrix.

## Verification

Before opening a pull request, run:

- `npm test` — runs unit tests in `test/linter.test.js`.
- `npm run lint:self` — runs the linter against this repository.
