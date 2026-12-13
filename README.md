# agents-lint

Fast, zero-dependency static linter and security scanner for AI coding agent configs (`AGENTS.md`, `CLAUDE.md`, `.cursorrules`, `SKILL.md`, and `mcp.json`).

[![CI](https://img.shields.io/github/actions/workflow/status/tony2622/agents-lint/ci.yml?branch=main&label=CI)](https://github.com/tony2622/agents-lint/actions/workflows/ci.yml)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)](#)
[![Node.js >= 18](https://img.shields.io/badge/node-%3E%3D18-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![SARIF 2.1.0](https://img.shields.io/badge/SARIF-2.1.0-blue)](https://docs.oasis-open.org/sarif/sarif/v2.1.0/sarif-v2.1.0.html)
[![License: MIT](https://img.shields.io/badge/license-MIT-lightgrey)](LICENSE)

---

## Why `agents-lint`?

AI agent instructions and MCP configurations are executable context — yet almost no repository validates them in CI. Two silent failure modes degrade agent reliability and expose developer machines:

1. **Context Drift:** Repositories evolve while `AGENTS.md`, `CLAUDE.md`, and `.cursorrules` silently rot — pointing agents at deleted files, renamed `package.json` scripts, or bloated 500-line manuals that burn context windows and trigger hallucinations.
2. **Config Supply-Chain & Prompt Injection Risks:** Unpinned `npx -y` MCP servers execute arbitrary remote code updates on every run, `.vscode/mcp.json` / `.mcp.json` files accidentally leak API tokens, and community `SKILL.md` files can hide invisible Unicode / Bidi override prompt injections.

**100% deterministic static analysis — runs locally and in CI in <50ms with \$0 LLM token cost and zero telemetry.**

---

## Quick Start

Run directly with `npx` (no installation or config file required):

```bash
npx agents-lint
```

Sample output when issues are detected:

```text
AGENTS.md
  ✖ L12 AGT001 Dead file path "src/legacy/auth.ts"
  ✖ L19 AGT002 Script "test:e2e" is not defined in package.json

skills/deploy/SKILL.md
  ✖ L4 SEC001 Hidden Unicode or Bidi override character detected

.vscode/mcp.json
  ⚠ L5 SEC003 Unpinned npx package "@modelcontextprotocol/server-github" in "github"; pin an explicit @version

Scanned 3 files — 3 errors, 1 warning
```

---

## Supported Agent Files

`agents-lint` automatically discovers agent instructions and MCP manifests across your repository (ignoring `.git`, `node_modules`, `dist`, and `coverage`):

| Ecosystem | Discovered Files |
| :--- | :--- |
| **OpenAI Codex** | `AGENTS.md` |
| **Claude Code** | `CLAUDE.md`, `.mcp.json` |
| **Agent Skills** | `**/SKILL.md` |
| **Cursor** | `.cursorrules`, `.cursor/rules/*.mdc`, `.cursor/rules/*.md`, `.cursor/mcp.json` |
| **VS Code** | `.vscode/mcp.json`, `mcp.json` |
| **GitHub Copilot** | `.github/copilot-instructions.md` |

---

## Rules Reference

| Rule ID | Name | Category | Severity | Description |
| :--- | :--- | :--- | :--- | :--- |
| `AGT001` | `no-dead-paths` | Context Quality | `error` | Fails when inline code paths or Markdown links reference non-existent repository files. |
| `AGT002` | `no-missing-scripts` | Context Quality | `error` | Fails when `npm run`, `pnpm run`, or `yarn` commands reference scripts missing from `package.json`. |
| `AGT003` | `context-budget` | Context Quality | `warning` | Warns when an instruction file exceeds `300` lines or `12,000` characters (~3,000 tokens). |
| `SEC001` | `no-hidden-unicode` | Security | `error` | Detects invisible Zero-Width chars, Bidi overrides (Trojan Source), and Unicode Tag prompt injections. |
| `SEC002` | `mcp-no-secrets` | Security | `error` | Fails on invalid MCP JSON or hardcoded secrets (`sk-...`, `ghp_...`, `AKIA...`, literal `TOKEN`/`SECRET`/`API_KEY`/`PASSWORD`). |
| `SEC003` | `mcp-pin-npx` | Security | `warning` | Warns when an `npx` or `bunx` MCP server omits an explicit `@version` pin (or uses `@latest`). |

### Rule Examples

#### `AGT001` (`no-dead-paths`) & `AGT002` (`no-missing-scripts`)

```markdown
<!-- Bad -->
Read `src/old-router.ts` before running `npm run build:legacy`.

<!-- Good -->
Read `src/router.ts` before running `npm run build`.
```

#### `SEC002` (`mcp-no-secrets`) & `SEC003` (`mcp-pin-npx`)

```json
// Bad
{
  "mcpServers": {
    "github": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-github"],
      "env": { "GITHUB_TOKEN": "ghp_xxxxxxxxxxxxxxxxxxxxxxxxxxxx" }
    }
  }
}

// Good
{
  "mcpServers": {
    "github": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-github@0.6.2"],
      "env": { "GITHUB_TOKEN": "${GITHUB_TOKEN}" }
    }
  }
}
```

---

## CI/CD & GitHub Security (SARIF)

### GitHub Actions + Code Scanning

Add `.github/workflows/agents-lint.yml` to fail PRs on broken agent configs and upload findings directly to **GitHub Security → Code scanning**:

```yaml
name: Agents Lint

on:
  push:
    branches: [main]
  pull_request:

permissions:
  contents: read
  security-events: write

jobs:
  agents-lint:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: tony2622/agents-lint@v0
        with:
          path: "."
          strict: "true"
          sarif-file: "agents-lint.sarif"

      - name: Upload SARIF to GitHub Code Scanning
        if: always()
        uses: github/codeql-action/upload-sarif@v3
        with:
          sarif_file: agents-lint.sarif
```

### Pre-commit / Husky

Enforce strict checks locally before every commit:

```bash
npx agents-lint --strict
```

---

## CLI Reference

```text
Usage: agents-lint [dir] [options]

Options:
  --format <text|json|sarif>  Output format (default: text)
  --strict                    Exit 1 on warnings as well as errors
  -h, --help                  Show help
  -v, --version               Show version
```

### Exit Codes

| Code | Meaning |
| :--- | :--- |
| `0` | No errors found (warnings allowed unless `--strict` is set), or no agent files in directory. |
| `1` | One or more `error` findings (or `warning` findings when `--strict` is enabled). |
| `2` | Invalid CLI arguments or output format. |

---

## Roadmap & Contributing

Contributions are very welcome! Check [CONTRIBUTING.md](CONTRIBUTING.md) to add a new rule in under 15 minutes. Planned milestones:

- [ ] `.agentslintrc.json` configuration for ignored paths, custom rules, and token budgets
- [ ] `Makefile` and `pyproject.toml` script resolution for `AGT002`
- [ ] `SEC004`: `uvx` / `pipx` MCP server version pinning
- [ ] Monorepo-aware nested `AGENTS.md` relative path scoping

See [SECURITY.md](SECURITY.md) for vulnerability reporting and [LICENSE](LICENSE) for MIT licensing details.
